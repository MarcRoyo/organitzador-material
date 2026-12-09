package main

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestDeltaCatalogMigratesLegacyDataAndKeepsDeletedSectionsDeleted(t *testing.T) {
	path := filepath.Join(t.TempDir(), "catalog.json")
	legacy := []byte(`[
		{"slug":"fontaneria","label":"Fontanería"},
		{"slug":"juntas","label":"Juntas","parent":"fontaneria","products":[
			{"name":"Junta","reference":"junta","image":"juntawc.jpg"}
		]}
	]`)
	if err := os.WriteFile(path, legacy, 0600); err != nil {
		t.Fatal(err)
	}
	store, err := newCatalogStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := store.list(); len(got) != 2 || len(got[1].Products) != 1 || got[1].Products[0].Reference != "junta" {
		t.Fatalf("unexpected migrated catalog: %+v", got)
	}
	if err := store.remove("juntas"); err != nil {
		t.Fatal(err)
	}
	if err := store.remove("fontaneria"); err != nil {
		t.Fatal(err)
	}
	reloaded, err := newCatalogStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(reloaded.list()) != 0 {
		t.Fatalf("deleted sections reappeared: %+v", reloaded.list())
	}
	if data, err := os.ReadFile(path); err != nil || !reflect.DeepEqual(data, legacy) {
		t.Fatalf("legacy backup changed: %s (%v)", data, err)
	}
}

func TestDeltaRejectsConcurrentSnapshotOverwrite(t *testing.T) {
	path := filepath.Join(t.TempDir(), "materials.delta")
	first, err := newMaterialStore(path)
	if err != nil {
		t.Fatal(err)
	}
	second, err := newMaterialStore(path)
	if err != nil {
		t.Fatal(err)
	}
	saved, err := first.Add(newMaterialRequest{Name: "Primero", Category: "Fontanería"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := second.Add(newMaterialRequest{Name: "Segundo", Category: "Fontanería"}); err == nil {
		t.Fatal("a stale writer unexpectedly overwrote a commit")
	}
	reloaded, err := newMaterialStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := reloaded.List(); len(got) != 1 || got[0] != saved {
		t.Fatalf("unexpected persisted materials: %+v", got)
	}
}
