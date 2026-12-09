package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

type Material struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Category  string    `json:"category"`
	Reference string    `json:"reference,omitempty"`
	Quantity  int       `json:"quantity"`
	Unit      string    `json:"unit,omitempty"`
	Location  string    `json:"location,omitempty"`
	Notes     string    `json:"notes,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

type newMaterialRequest struct {
	Name      string `json:"name" binding:"required,max=120"`
	Category  string `json:"category" binding:"required,max=80"`
	Reference string `json:"reference" binding:"max=120"`
	Quantity  int    `json:"quantity" binding:"gte=0"`
	Unit      string `json:"unit" binding:"max=20"`
	Location  string `json:"location" binding:"max=120"`
	Notes     string `json:"notes" binding:"max=1000"`
}

type materialStore struct {
	mu        sync.RWMutex
	path      string
	materials []Material
}

func newMaterialStore(path string) (*materialStore, error) {
	store := &materialStore{path: path}
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return store, nil
		}
		return nil, fmt.Errorf("read materials file: %w", err)
	}
	if err := json.Unmarshal(data, &store.materials); err != nil {
		return nil, fmt.Errorf("parse materials file: %w", err)
	}
	return store, nil
}

func (s *materialStore) List() []Material {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]Material{}, s.materials...)
}

func (s *materialStore) Add(input newMaterialRequest) (Material, error) {
	var idBytes [16]byte
	if _, err := rand.Read(idBytes[:]); err != nil {
		return Material{}, fmt.Errorf("generate material id: %w", err)
	}

	material := Material{
		ID:        hex.EncodeToString(idBytes[:]),
		Name:      input.Name,
		Category:  input.Category,
		Reference: input.Reference,
		Quantity:  input.Quantity,
		Unit:      input.Unit,
		Location:  input.Location,
		Notes:     input.Notes,
		CreatedAt: time.Now().UTC(),
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	updated := append(append([]Material(nil), s.materials...), material)
	data, err := json.MarshalIndent(updated, "", "  ")
	if err != nil {
		return Material{}, fmt.Errorf("encode materials: %w", err)
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0755); err != nil {
		return Material{}, fmt.Errorf("create materials directory: %w", err)
	}
	temp, err := os.CreateTemp(filepath.Dir(s.path), ".materials-*.json")
	if err != nil {
		return Material{}, fmt.Errorf("create temporary materials file: %w", err)
	}
	defer os.Remove(temp.Name())
	if _, err := temp.Write(data); err != nil {
		temp.Close()
		return Material{}, fmt.Errorf("write materials file: %w", err)
	}
	if err := temp.Close(); err != nil {
		return Material{}, fmt.Errorf("close materials file: %w", err)
	}
	if err := os.Rename(temp.Name(), s.path); err != nil {
		return Material{}, fmt.Errorf("replace materials file: %w", err)
	}
	s.materials = updated
	return material, nil
}
