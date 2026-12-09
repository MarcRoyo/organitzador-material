package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/parquet-go/parquet-go"
)

// The portal owns these local Delta tables. Each commit replaces the active
// Parquet snapshot, retaining previous versions in the transaction log.
type deltaTable[T any] struct {
	path            string
	schema          string
	previousSchemas []string
	metadata        *deltaMetadata
	version         int64
	activeFile      string
}

type deltaAction struct {
	Protocol *deltaProtocol `json:"protocol,omitempty"`
	Metadata *deltaMetadata `json:"metaData,omitempty"`
	Add      *deltaAdd      `json:"add,omitempty"`
	Remove   *deltaRemove   `json:"remove,omitempty"`
}

type deltaProtocol struct {
	MinReaderVersion int `json:"minReaderVersion"`
	MinWriterVersion int `json:"minWriterVersion"`
}

type deltaMetadata struct {
	ID               string            `json:"id"`
	Format           deltaFormat       `json:"format"`
	SchemaString     string            `json:"schemaString"`
	PartitionColumns []string          `json:"partitionColumns"`
	Configuration    map[string]string `json:"configuration"`
	CreatedTime      int64             `json:"createdTime"`
}

type deltaFormat struct {
	Provider string            `json:"provider"`
	Options  map[string]string `json:"options"`
}

type deltaAdd struct {
	Path             string            `json:"path"`
	PartitionValues  map[string]string `json:"partitionValues"`
	Size             int64             `json:"size"`
	ModificationTime int64             `json:"modificationTime"`
	DataChange       bool              `json:"dataChange"`
}

type deltaRemove struct {
	Path              string `json:"path"`
	DeletionTimestamp int64  `json:"deletionTimestamp"`
	DataChange        bool   `json:"dataChange"`
}

func openDeltaTable[T any](path, schema string, initial []T, previousSchemas ...string) (*deltaTable[T], []T, error) {
	table := &deltaTable[T]{path: path, schema: schema, previousSchemas: previousSchemas, version: -1}
	if err := table.replay(); err != nil {
		return nil, nil, fmt.Errorf("load Delta table %s: %w", path, err)
	}
	if table.version == -1 {
		if err := table.commit(initial); err != nil {
			return nil, nil, err
		}
		return table, initial, nil
	}
	rows, err := parquet.ReadFile[T](filepath.Join(path, table.activeFile))
	if err != nil {
		return nil, nil, fmt.Errorf("read Delta table %s: %w", path, err)
	}
	return table, rows, nil
}

func (t *deltaTable[T]) logDirectory() string {
	return filepath.Join(t.path, "_delta_log")
}

func (t *deltaTable[T]) replay() error {
	entries, err := os.ReadDir(t.logDirectory())
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, entry := range entries {
		name := entry.Name()
		if len(name) != 25 || !strings.HasSuffix(name, ".json") {
			continue
		}
		version, err := strconv.ParseInt(name[:20], 10, 64)
		if err != nil || version != t.version+1 {
			return fmt.Errorf("unexpected Delta log version %q", name)
		}
		data, err := os.ReadFile(filepath.Join(t.logDirectory(), name))
		if err != nil {
			return err
		}
		if err := t.apply(data, version); err != nil {
			return fmt.Errorf("apply Delta log version %d: %w", version, err)
		}
		t.version = version
	}
	return nil
}

func (t *deltaTable[T]) apply(data []byte, version int64) error {
	decoder := json.NewDecoder(bytes.NewReader(data))
	var protocol, metadata bool
	var added, removed string
	for {
		var action deltaAction
		err := decoder.Decode(&action)
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		if action.Protocol != nil {
			protocol = true
			if action.Protocol.MinReaderVersion != 1 || action.Protocol.MinWriterVersion != 2 {
				return errors.New("unsupported Delta protocol")
			}
		}
		if action.Metadata != nil {
			metadata = true
			if (action.Metadata.SchemaString != t.schema && !slices.Contains(t.previousSchemas, action.Metadata.SchemaString)) ||
				action.Metadata.Format.Provider != "parquet" ||
				len(action.Metadata.PartitionColumns) > 0 || len(action.Metadata.Configuration) > 0 {
				return errors.New("unsupported Delta metadata")
			}
			t.metadata = action.Metadata
		}
		if action.Add != nil {
			if added != "" || !strings.HasPrefix(action.Add.Path, "part-") || !strings.HasSuffix(action.Add.Path, ".parquet") ||
				filepath.Base(action.Add.Path) != action.Add.Path || len(action.Add.PartitionValues) > 0 {
				return errors.New("invalid Delta snapshot file")
			}
			added = action.Add.Path
		}
		if action.Remove != nil {
			if removed != "" || action.Remove.Path == "" {
				return errors.New("invalid Delta snapshot removal")
			}
			removed = action.Remove.Path
		}
	}
	if added == "" || removed != t.activeFile || (version == 0 && (!protocol || !metadata)) {
		return errors.New("incomplete Delta snapshot commit")
	}
	t.activeFile = added
	return nil
}

func (t *deltaTable[T]) commit(rows []T) error {
	if err := os.MkdirAll(t.logDirectory(), 0755); err != nil {
		return err
	}
	file, err := os.CreateTemp(t.path, "part-*.parquet")
	if err != nil {
		return err
	}
	committed := false
	defer func() {
		file.Close()
		if !committed {
			os.Remove(file.Name())
		}
	}()

	if err := parquet.Write(file, rows); err != nil {
		return fmt.Errorf("write Delta Parquet snapshot: %w", err)
	}
	info, err := file.Stat()
	if err != nil {
		return err
	}
	if err := file.Sync(); err != nil {
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	if err := syncDirectory(t.path); err != nil {
		return err
	}

	now := time.Now().UnixMilli()
	name := info.Name()
	actions := []deltaAction{}
	metadata := t.metadata
	if t.version == -1 {
		id, err := uuid.NewRandom()
		if err != nil {
			return err
		}
		metadata = &deltaMetadata{
			ID: id.String(), Format: deltaFormat{Provider: "parquet", Options: map[string]string{}},
			SchemaString: t.schema, PartitionColumns: []string{},
			Configuration: map[string]string{}, CreatedTime: now,
		}
		actions = append(actions,
			deltaAction{Protocol: &deltaProtocol{MinReaderVersion: 1, MinWriterVersion: 2}},
			deltaAction{Metadata: metadata},
		)
	} else {
		actions = append(actions, deltaAction{Remove: &deltaRemove{
			Path: t.activeFile, DeletionTimestamp: now, DataChange: true,
		}})
		if metadata.SchemaString != t.schema {
			upgraded := *metadata
			upgraded.SchemaString = t.schema
			metadata = &upgraded
			actions = append(actions, deltaAction{Metadata: metadata})
		}
	}
	actions = append(actions, deltaAction{Add: &deltaAdd{
		Path: name, PartitionValues: map[string]string{}, Size: info.Size(),
		ModificationTime: now, DataChange: true,
	}})
	nextVersion := t.version + 1
	if err := t.publish(nextVersion, actions); err != nil {
		return fmt.Errorf("commit Delta table %s: %w", t.path, err)
	}
	committed = true
	t.version, t.activeFile, t.metadata = nextVersion, name, metadata
	return nil
}

func (t *deltaTable[T]) publish(version int64, actions []deltaAction) error {
	temp, err := os.CreateTemp(t.logDirectory(), ".commit-*")
	if err != nil {
		return err
	}
	defer os.Remove(temp.Name())
	defer temp.Close()
	encoder := json.NewEncoder(temp)
	for _, action := range actions {
		if err := encoder.Encode(action); err != nil {
			return err
		}
	}
	if err := temp.Sync(); err != nil {
		return err
	}
	if err := temp.Close(); err != nil {
		return err
	}
	path := filepath.Join(t.logDirectory(), fmt.Sprintf("%020d.json", version))
	// A hard link publishes the complete commit atomically and fails if
	// another writer has already published this version.
	if err := os.Link(temp.Name(), path); err != nil {
		return err
	}
	if err := syncDirectory(t.logDirectory()); err != nil {
		log.Printf("Delta commit %s was published but directory sync failed: %v", path, err)
	}
	return nil
}

func syncDirectory(path string) error {
	dir, err := os.Open(path)
	if err != nil {
		return err
	}
	defer dir.Close()
	return dir.Sync()
}

func deltaPath(path string) string {
	if strings.HasSuffix(path, ".json") {
		return strings.TrimSuffix(path, ".json") + ".delta"
	}
	return path
}

func openPortalTable[T any](path, schema string, seed []T, previousSchemas ...string) (*deltaTable[T], []T, error) {
	tablePath := deltaPath(path)
	// Once Delta has an initial commit, the old JSON is only a backup.
	firstCommit := filepath.Join(tablePath, "_delta_log", "00000000000000000000.json")
	if tablePath != path {
		if _, err := os.Stat(firstCommit); errors.Is(err, os.ErrNotExist) {
			data, err := os.ReadFile(path)
			switch {
			case err == nil:
				if err := json.Unmarshal(data, &seed); err != nil {
					return nil, nil, fmt.Errorf("parse legacy data %s: %w", path, err)
				}
			case !errors.Is(err, os.ErrNotExist):
				return nil, nil, fmt.Errorf("read legacy data %s: %w", path, err)
			}
		} else if err != nil {
			return nil, nil, err
		}
	}
	return openDeltaTable(tablePath, schema, seed, previousSchemas...)
}
