package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
)

const backupFilename = "delta-backup.json"

type deltaBackup struct {
	Version      int                    `json:"version"`
	Materials    []Material             `json:"materials"`
	Catalog      []catalogSection       `json:"catalog"`
	Repositories []repository           `json:"repositories"`
	Assignments  []repositoryAssignment `json:"repository_assignments"`
}

type backupStore struct {
	path, recoveryPath string
	materials          *materialStore
	catalog            *catalogStore
	repositories       *repositoryStore
	assignments        *assignmentStore
}

func (s backupStore) lock() func() {
	// Repository operations also acquire material, catalog or assignment locks.
	s.repositories.mu.Lock()
	s.materials.mu.Lock()
	s.catalog.mu.Lock()
	s.assignments.mu.Lock()
	return func() {
		s.assignments.mu.Unlock()
		s.catalog.mu.Unlock()
		s.materials.mu.Unlock()
		s.repositories.mu.Unlock()
	}
}

func (s backupStore) snapshot() deltaBackup {
	return deltaBackup{
		Version:      1,
		Materials:    append([]Material{}, s.materials.materials...),
		Catalog:      append([]catalogSection{}, s.catalog.sections...),
		Repositories: append([]repository{}, s.repositories.repositories...),
		Assignments:  append([]repositoryAssignment{}, s.assignments.assignments...),
	}
}

var errInvalidBackup = errors.New("El JSON debe ser una copia válida e incluir las cuatro tablas.")

func readBackup(path string) (deltaBackup, error) {
	var backup deltaBackup
	data, err := os.ReadFile(path)
	if err != nil {
		return backup, err
	}
	if err := json.Unmarshal(data, &backup); err != nil || backup.Version != 1 ||
		backup.Materials == nil || backup.Catalog == nil || backup.Repositories == nil || backup.Assignments == nil {
		return backup, errInvalidBackup
	}
	if !uniqueBackupKeys(backup.Materials, func(row Material) string { return row.ID }) ||
		!uniqueBackupKeys(backup.Catalog, func(row catalogSection) string { return row.Slug }) ||
		!uniqueBackupKeys(backup.Repositories, func(row repository) string { return row.Reference }) {
		return backup, errInvalidBackup
	}
	seen := make(map[repositoryAssignment]bool, len(backup.Assignments))
	for _, assignment := range backup.Assignments {
		if assignment.Repository == "" || assignment.Category == "" || seen[assignment] {
			return backup, errInvalidBackup
		}
		seen[assignment] = true
	}
	return backup, nil
}

func uniqueBackupKeys[T any](rows []T, key func(T) string) bool {
	seen := make(map[string]bool, len(rows))
	for _, row := range rows {
		id := key(row)
		if id == "" || seen[id] {
			return false
		}
		seen[id] = true
	}
	return true
}

func writeBackup(path string, backup deltaBackup) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	temp, err := os.CreateTemp(dir, ".delta-backup-*")
	if err != nil {
		return err
	}
	defer os.Remove(temp.Name())
	defer temp.Close()
	encoder := json.NewEncoder(temp)
	encoder.SetIndent("", "  ")
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(backup); err != nil {
		return err
	}
	if err := temp.Sync(); err != nil {
		return err
	}
	if err := temp.Close(); err != nil {
		return err
	}
	if err := os.Rename(temp.Name(), path); err != nil {
		return err
	}
	return syncDirectory(dir)
}

type backupChange struct {
	apply, undo func() error
}

func replaceBackupRows[T any](table *deltaTable[T], current *[]T, rows []T) backupChange {
	previous := *current
	replace := func(values []T) error {
		if err := table.commit(values); err != nil {
			return err
		}
		*current = values
		return nil
	}
	return backupChange{
		apply: func() error { return replace(rows) },
		undo:  func() error { return replace(previous) },
	}
}

func (s backupStore) changes(backup deltaBackup) []backupChange {
	return []backupChange{
		replaceBackupRows(s.materials.table, &s.materials.materials, backup.Materials),
		replaceBackupRows(s.catalog.table, &s.catalog.sections, backup.Catalog),
		replaceBackupRows(s.repositories.table, &s.repositories.repositories, backup.Repositories),
		replaceBackupRows(s.assignments.table, &s.assignments.assignments, backup.Assignments),
	}
}

func (s backupStore) clearRecovery() error {
	if err := os.Remove(s.recoveryPath); err != nil {
		return err
	}
	// The restore is complete once the recovery file has been removed.
	if err := syncDirectory(filepath.Dir(s.recoveryPath)); err != nil {
		log.Printf("could not sync backup recovery directory: %v", err)
	}
	return nil
}

// Recover the original snapshot if the process stopped mid-restore.
func (s backupStore) recover() error {
	backup, err := readBackup(s.recoveryPath)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, change := range s.changes(backup) {
		if err := change.apply(); err != nil {
			return err
		}
	}
	return s.clearRecovery()
}

func (s backupStore) restore(backup deltaBackup) error {
	if err := writeBackup(s.recoveryPath, s.snapshot()); err != nil {
		return err
	}
	changes := s.changes(backup)
	for i, change := range changes {
		if err := change.apply(); err != nil {
			var rollbackErr error
			for j := i - 1; j >= 0; j-- {
				rollbackErr = errors.Join(rollbackErr, changes[j].undo())
			}
			if rollbackErr == nil {
				rollbackErr = s.clearRecovery()
			}
			return errors.Join(err, rollbackErr)
		}
	}
	return s.clearRecovery()
}

func registerBackupRoutes(r *gin.Engine, store backupStore) {
	api := r.Group("/api/backups", func(c *gin.Context) {
		if c.ContentType() != "application/json" {
			c.AbortWithStatusJSON(http.StatusUnsupportedMediaType, gin.H{"error": "La operación requiere una solicitud JSON."})
		}
	})
	api.POST("", func(c *gin.Context) {
		unlock := store.lock()
		defer unlock()
		if err := writeBackup(store.path, store.snapshot()); err != nil {
			log.Printf("could not save backup: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo guardar la copia JSON."})
			return
		}
		c.Status(http.StatusNoContent)
	})
	api.POST("/restore", func(c *gin.Context) {
		unlock := store.lock()
		defer unlock()
		backup, err := readBackup(store.path)
		switch {
		case errors.Is(err, os.ErrNotExist):
			c.JSON(http.StatusNotFound, gin.H{"error": "No se encontró backups/" + backupFilename + "."})
			return
		case errors.Is(err, errInvalidBackup):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		case err == nil:
			if _, pending := os.Stat(store.recoveryPath); !errors.Is(pending, os.ErrNotExist) {
				err = fmt.Errorf("previous restore recovery is pending: %v", pending)
			} else {
				err = store.restore(backup)
			}
		}
		if err != nil {
			log.Printf("could not restore backup: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo completar la restauración."})
			return
		}
		c.Status(http.StatusNoContent)
	})
}
