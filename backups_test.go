package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/gin-gonic/gin"
)

func openBackupTestStore(t *testing.T, dir string) backupStore {
	t.Helper()
	materials, err := newMaterialStore(filepath.Join(dir, "materials.delta"))
	if err != nil {
		t.Fatal(err)
	}
	catalog, err := newCatalogStore(filepath.Join(dir, "catalog.delta"))
	if err != nil {
		t.Fatal(err)
	}
	repositories, err := newRepositoryStore(filepath.Join(dir, "repositories.delta"))
	if err != nil {
		t.Fatal(err)
	}
	assignments, err := newAssignmentStore(filepath.Join(dir, "assignments.delta"))
	if err != nil {
		t.Fatal(err)
	}
	return backupStore{
		path:         filepath.Join(dir, "backups", backupFilename),
		recoveryPath: filepath.Join(dir, ".restore-pending.json"),
		materials:    materials, catalog: catalog, repositories: repositories, assignments: assignments,
	}
}

func TestBackupRoutesReplaceAllTables(t *testing.T) {
	dir := t.TempDir()
	store := openBackupTestStore(t, dir)
	router := gin.New()
	registerBackupRoutes(router, store)
	request := func(path string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, path, nil)
		req.Header.Set("Content-Type", "application/json")
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, req)
		if recorder.Code != want {
			t.Fatalf("%s: got %d, want %d: %s", path, recorder.Code, want, recorder.Body)
		}
	}

	request("/api/backups/restore", http.StatusNotFound)
	if _, err := store.materials.Add(newMaterialRequest{Name: "Tornillo", Category: "Ferretería"}); err != nil {
		t.Fatal(err)
	}
	want := store.snapshot()
	request("/api/backups", http.StatusNoContent)
	saved, err := readBackup(store.path)
	if err != nil || !reflect.DeepEqual(saved, want) {
		t.Fatalf("backup round trip failed: %v", err)
	}

	empty := deltaBackup{Version: 1, Materials: []Material{}, Catalog: []catalogSection{}, Repositories: []repository{}, Assignments: []repositoryAssignment{}}
	if err := writeBackup(store.path, empty); err != nil {
		t.Fatal(err)
	}
	request("/api/backups/restore", http.StatusNoContent)
	if got := openBackupTestStore(t, dir).snapshot(); !reflect.DeepEqual(got, empty) {
		t.Fatal("restoring an empty backup did not clear all four tables")
	}
	if err := writeBackup(store.path, saved); err != nil {
		t.Fatal(err)
	}
	request("/api/backups/restore", http.StatusNoContent)
	// Parquet can return an empty product list where JSON omitted it.
	gotJSON, err := json.Marshal(openBackupTestStore(t, dir).snapshot())
	if err != nil {
		t.Fatal(err)
	}
	wantJSON, err := json.Marshal(want)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(gotJSON, wantJSON) {
		t.Fatal("restored rows did not persist across reopening")
	}
	if err := os.WriteFile(store.path, []byte(`{"version":1,"materials":[]}`), 0600); err != nil {
		t.Fatal(err)
	}
	request("/api/backups/restore", http.StatusBadRequest)
	if !reflect.DeepEqual(store.snapshot(), want) {
		t.Fatal("invalid backup changed existing rows")
	}
}

func TestBackupRecoversInterruptedRestore(t *testing.T) {
	dir := t.TempDir()
	store := openBackupTestStore(t, dir)
	original := store.snapshot()
	if err := writeBackup(store.recoveryPath, original); err != nil {
		t.Fatal(err)
	}
	if err := store.catalog.replace(nil); err != nil {
		t.Fatal(err)
	}
	reopened := openBackupTestStore(t, dir)
	if err := reopened.recover(); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(reopened.snapshot(), original) {
		t.Fatal("startup recovery did not restore the original data")
	}
	if _, err := os.Stat(reopened.recoveryPath); !os.IsNotExist(err) {
		t.Fatalf("recovery file should have been removed: %v", err)
	}
}

func TestBackupRestoreRollsBackOnWriteFailure(t *testing.T) {
	dir := t.TempDir()
	store := openBackupTestStore(t, dir)
	if _, err := store.materials.Add(newMaterialRequest{Name: "Tornillo", Category: "Ferretería"}); err != nil {
		t.Fatal(err)
	}
	original := store.snapshot()
	replacement := original
	replacement.Materials = []Material{}

	// Fail the second commit after the materials table has been replaced.
	blocked := filepath.Join(dir, "blocked")
	if err := os.WriteFile(blocked, nil, 0600); err != nil {
		t.Fatal(err)
	}
	store.catalog.table.path = blocked
	if err := store.restore(replacement); err == nil {
		t.Fatal("expected a restore error")
	}
	if !reflect.DeepEqual(store.snapshot(), original) {
		t.Fatal("failed restore changed the in-memory data")
	}
	if !reflect.DeepEqual(openBackupTestStore(t, dir).snapshot().Materials, original.Materials) {
		t.Fatal("failed restore changed the persisted materials")
	}
	if _, err := os.Stat(store.recoveryPath); !os.IsNotExist(err) {
		t.Fatalf("recovery file should have been removed after rollback: %v", err)
	}
}
