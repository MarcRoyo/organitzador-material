package main

import (
	"encoding/json"
	"path/filepath"
	"testing"
)

func TestInitialRepositoryAssignmentsMatchCatalog(t *testing.T) {
	var sections []catalogSection
	if err := json.Unmarshal(defaultCatalog, &sections); err != nil {
		t.Fatal(err)
	}
	assignments := initialAssignments()
	if len(assignments) != 52 {
		t.Fatalf("got %d assignments, want 52", len(assignments))
	}
	seen := make(map[repositoryAssignment]bool)
	for _, assignment := range assignments {
		if seen[assignment] || !assignment.valid(sections, initialRepositories) {
			t.Errorf("duplicate or invalid seed assignment: %+v", assignment)
		}
		seen[assignment] = true
	}
}

func TestRepositoryAssignmentsPersistAndDoNotReseedRemovedRows(t *testing.T) {
	path := filepath.Join(t.TempDir(), "repository_assignments.delta")
	store, err := newAssignmentStore(path)
	if err != nil {
		t.Fatal(err)
	}
	removed := store.list()[0]
	if err := store.change(removed, true); err != nil {
		t.Fatal(err)
	}
	added := repositoryAssignment{Repository: "RP0009", Category: "climatizacion"}
	if err := store.change(added, false); err != nil {
		t.Fatal(err)
	}
	if err := store.change(added, false); err != errAssignmentExists {
		t.Fatalf("duplicate add error = %v", err)
	}

	reloaded, err := newAssignmentStore(path)
	if err != nil {
		t.Fatal(err)
	}
	assignments := reloaded.list()
	if len(assignments) != 52 || assignments[len(assignments)-1] != added {
		t.Fatalf("changes were not persisted: %+v", assignments)
	}
	for _, assignment := range assignments {
		if assignment == removed {
			t.Fatal("removed assignment was restored from the seed")
		}
	}
}
