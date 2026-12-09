package main

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"
)

const materialsSchemaFields = `{"type":"struct","fields":[
	{"name":"id","type":"string","nullable":false,"metadata":{}},
	{"name":"name","type":"string","nullable":false,"metadata":{}},
	{"name":"category","type":"string","nullable":false,"metadata":{}},
	{"name":"reference","type":"string","nullable":false,"metadata":{}},
	{"name":"quantity","type":"long","nullable":false,"metadata":{}},
	{"name":"unit","type":"string","nullable":false,"metadata":{}},
	{"name":"location","type":"string","nullable":false,"metadata":{}},
	{"name":"notes","type":"string","nullable":false,"metadata":{}},
	{"name":"created_at","type":"string","nullable":false,"metadata":{}}`
const materialsSchemaV1 = materialsSchemaFields + `
]}`
const materialsSchema = materialsSchemaFields + `,
	{"name":"catalog_section","type":"string","nullable":true,"metadata":{}}
]}`

type Material struct {
	ID             string  `json:"id" parquet:"id"`
	Name           string  `json:"name" parquet:"name"`
	Category       string  `json:"category" parquet:"category"`
	Reference      string  `json:"reference,omitempty" parquet:"reference"`
	Quantity       int64   `json:"quantity" parquet:"quantity"`
	Unit           string  `json:"unit,omitempty" parquet:"unit"`
	Location       string  `json:"location,omitempty" parquet:"location"`
	Notes          string  `json:"notes,omitempty" parquet:"notes"`
	CreatedAt      string  `json:"created_at" parquet:"created_at"`
	CatalogSection *string `json:"catalog_section,omitempty" parquet:"catalog_section"`
}

type newMaterialRequest struct {
	Name           string `json:"name" binding:"required,max=120"`
	Category       string `json:"category" binding:"required,max=80"`
	Reference      string `json:"reference" binding:"max=120"`
	Quantity       int    `json:"quantity" binding:"gte=0"`
	Unit           string `json:"unit" binding:"max=20"`
	Location       string `json:"location" binding:"max=120"`
	Notes          string `json:"notes" binding:"max=1000"`
	CatalogSection string `json:"catalog_section" binding:"max=80"`
}

type materialStore struct {
	mu        sync.RWMutex
	table     *deltaTable[Material]
	materials []Material
}

func newMaterialStore(path string) (*materialStore, error) {
	table, materials, err := openPortalTable[Material](path, materialsSchema, nil, materialsSchemaV1)
	if err != nil {
		return nil, err
	}
	return &materialStore{table: table, materials: materials}, nil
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
		ID:             hex.EncodeToString(idBytes[:]),
		Name:           input.Name,
		Category:       input.Category,
		Reference:      input.Reference,
		Quantity:       int64(input.Quantity),
		Unit:           input.Unit,
		Location:       input.Location,
		Notes:          input.Notes,
		CreatedAt:      time.Now().UTC().Format(time.RFC3339Nano),
		CatalogSection: sectionPointer(input.CatalogSection),
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	updated := append(append([]Material(nil), s.materials...), material)
	if err := s.table.commit(updated); err != nil {
		return Material{}, err
	}
	s.materials = updated
	return material, nil
}

type materialPlacement struct {
	Category       string `json:"category" binding:"required,max=80"`
	CatalogSection string `json:"catalog_section" binding:"max=80"`
	Location       string `json:"location" binding:"max=120"`
}

var errMaterialNotFound = errors.New("material not found")

func (s *materialStore) updatePlacement(id string, input materialPlacement) (Material, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	index := slices.IndexFunc(s.materials, func(material Material) bool { return material.ID == id })
	if index < 0 {
		return Material{}, errMaterialNotFound
	}
	updated := slices.Clone(s.materials)
	updated[index].Category = input.Category
	updated[index].CatalogSection = sectionPointer(input.CatalogSection)
	updated[index].Location = input.Location
	if err := s.table.commit(updated); err != nil {
		return Material{}, err
	}
	s.materials = updated
	return updated[index], nil
}

func sectionPointer(slug string) *string {
	if slug == "" {
		return nil
	}
	return &slug
}

// Classifications with a catalog identifier use the category name from the
// catalog. Older API callers may continue supplying a category name alone.
func (s *catalogStore) resolveMaterialCategory(label, slug string) (string, bool) {
	if slug == "" {
		return label, strings.TrimSpace(label) != ""
	}
	s.mu.RLock()
	defer s.mu.RUnlock()

	index := sectionIndex(s.sections, slug)
	if index < 0 {
		return "", false
	}
	section := s.sections[index]
	if section.Parent == "" {
		return section.Label, true
	}
	parent := sectionIndex(s.sections, section.Parent)
	if parent < 0 {
		return "", false
	}
	return s.sections[parent].Label, true
}
