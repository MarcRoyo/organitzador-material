package main

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestRepositoryManagement(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "repositories.delta")
	repositories, err := newRepositoryStore(path)
	if err != nil {
		t.Fatal(err)
	}
	materials, err := newMaterialStore(filepath.Join(dir, "materials.delta"))
	if err != nil {
		t.Fatal(err)
	}
	assignments, err := newAssignmentStore(filepath.Join(dir, "assignments.delta"))
	if err != nil {
		t.Fatal(err)
	}

	router := gin.New()
	registerRepositoryRoutes(router, repositories, materials, assignments)
	request := func(method, reference, body string, want int) *httptest.ResponseRecorder {
		t.Helper()
		url := "/api/repositories"
		if reference != "" {
			url += "/" + reference
		}
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(method, url, strings.NewReader(body)))
		if recorder.Code != want {
			t.Fatalf("%s %s returned %d, want %d: %s", method, url, recorder.Code, want, recorder.Body)
		}
		return recorder
	}

	request(http.MethodPost, "", `{"reference":"rp0010","description":"Caja nueva"}`, http.StatusCreated)
	request(http.MethodPost, "", `{"reference":"RP0010","description":"Duplicada"}`, http.StatusConflict)
	request(http.MethodPatch, "RP0010", `{"description":"Descripción actualizada"}`, http.StatusOK)
	if _, err := materials.Add(newMaterialRequest{Name: "Tornillo", Category: "Ferretería", Location: " rp0009 "}); err != nil {
		t.Fatal(err)
	}
	for _, ref := range []string{"RP0001", "RP0009"} {
		response := request(http.MethodDelete, ref, "", http.StatusConflict)
		if !strings.Contains(response.Body.String(), "categorías o materiales asociados") {
			t.Fatalf("missing association message: %s", response.Body)
		}
	}
	request(http.MethodDelete, "RP0008", "", http.StatusNoContent)
	request(http.MethodDelete, "RP0008", "", http.StatusNotFound)

	reloaded, err := newRepositoryStore(path)
	if err != nil {
		t.Fatal(err)
	}
	rows := reloaded.list()
	if len(rows) != len(initialRepositories) ||
		!slices.Contains(rows, repository{Reference: "RP0010", Description: "Descripción actualizada"}) ||
		slices.ContainsFunc(rows, func(repo repository) bool { return repo.Reference == "RP0008" }) {
		t.Fatalf("unexpected repositories after reopening: %+v", rows)
	}
}
