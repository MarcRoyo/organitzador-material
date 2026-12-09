package main

import (
	"path/filepath"
	"testing"
)

func TestMaterialStorePersistsRecords(t *testing.T) {
	path := filepath.Join(t.TempDir(), "data", "materials.json")
	store, err := newMaterialStore(path)
	if err != nil {
		t.Fatalf("newMaterialStore() error = %v", err)
	}

	created, err := store.Add(newMaterialRequest{
		Name:     "Válvula de paso",
		Category: "Fontanería",
		Quantity: 3,
		Unit:     "unidades",
	})
	if err != nil {
		t.Fatalf("Add() error = %v", err)
	}

	reloaded, err := newMaterialStore(path)
	if err != nil {
		t.Fatalf("reload store error = %v", err)
	}
	materials := reloaded.List()
	if len(materials) != 1 {
		t.Fatalf("List() returned %d records, want 1", len(materials))
	}
	if materials[0].ID != created.ID || materials[0].Name != created.Name {
		t.Fatalf("persisted material = %+v, want %+v", materials[0], created)
	}
}
