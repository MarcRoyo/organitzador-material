package main

import (
	"log"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

type repository struct {
	Reference   string `json:"reference" parquet:"reference"`
	Description string `json:"description" parquet:"description"`
}

const repositoriesSchema = `{"type":"struct","fields":[
	{"name":"reference","type":"string","nullable":false,"metadata":{}},
	{"name":"description","type":"string","nullable":false,"metadata":{}}
]}`

var initialRepositories = []repository{
	{Reference: "RP0001", Description: "Caixa de plastic grossa, amb tapa rosa i amb la etiqueta"},
	{Reference: "RP0002", Description: "Caixa de plastic mitjana, amb la etiqueta"},
	{Reference: "RP0003", Description: "Caixa de plastic mitjana, amb la etiqueta"},
	{Reference: "RP0004", Description: "Caixa de plastic grossa, amb tapa taronja i amb la etiqueta"},
	{Reference: "RP0005", Description: "Caixa de plastic mitjana tapa blava, amb la etiqueta"},
	{Reference: "RP0006", Description: "Caixa verda grossa de verdures, amb la etiqueta"},
	{Reference: "RP0007", Description: "Caixa verda grossa de verdures, amb la etiqueta"},
	{Reference: "RP0008", Description: "Caixa verda grossa de verdures, amb la etiqueta"},
	{Reference: "RP0009", Description: "Caixa negra mitjana de verdures, amb la etiqueta"},
}

type repositoryStore struct {
	mu           sync.RWMutex
	table        *deltaTable[repository]
	repositories []repository
}

func newRepositoryStore(path string) (*repositoryStore, error) {
	table, repositories, err := openDeltaTable(path, repositoriesSchema, initialRepositories)
	if err != nil {
		return nil, err
	}
	return &repositoryStore{table: table, repositories: repositories}, nil
}

func (s *repositoryStore) list() []repository {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]repository{}, s.repositories...)
}

var repositoryReference = regexp.MustCompile(`^[A-Z0-9][A-Z0-9_-]{0,79}$`)

func registerRepositoryRoutes(r *gin.Engine, store *repositoryStore, materials *materialStore, assignments *assignmentStore) {
	r.GET("/api/repositories", func(c *gin.Context) { c.JSON(http.StatusOK, store.list()) })

	mutate := func(c *gin.Context) {
		ref := c.Param("reference")
		var input struct {
			Reference   string `json:"reference" binding:"max=80"`
			Description string `json:"description" binding:"required,max=1000"`
		}
		if c.Request.Method != http.MethodDelete {
			if err := c.ShouldBindJSON(&input); err != nil || strings.TrimSpace(input.Description) == "" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Introduce una descripción válida."})
				return
			}
			input.Description = strings.TrimSpace(input.Description)
		}
		if c.Request.Method == http.MethodPost {
			ref = strings.ToUpper(strings.TrimSpace(input.Reference))
			if !repositoryReference.MatchString(ref) {
				c.JSON(http.StatusBadRequest, gin.H{"error": "La referencia debe empezar por una letra o un número y solo puede contener letras, números, guiones y guiones bajos."})
				return
			}
		}

		store.mu.Lock()
		defer store.mu.Unlock()
		index := slices.IndexFunc(store.repositories, func(repo repository) bool { return repo.Reference == ref })
		updated := slices.Clone(store.repositories)
		repo := repository{Reference: ref, Description: input.Description}
		status := http.StatusOK
		switch {
		case c.Request.Method == http.MethodPost:
			if index >= 0 {
				c.JSON(http.StatusConflict, gin.H{"error": "Ya existe un repositorio con esa referencia."})
				return
			}
			updated = append(updated, repo)
			status = http.StatusCreated
		case index < 0:
			c.JSON(http.StatusNotFound, gin.H{"error": "Este repositorio no está disponible."})
			return
		case c.Request.Method == http.MethodDelete:
			// Keep material writes out until the association check and deletion finish.
			materials.mu.RLock()
			defer materials.mu.RUnlock()
			if slices.ContainsFunc(materials.materials, func(material Material) bool {
				return strings.ToUpper(strings.TrimSpace(material.Location)) == ref
			}) || slices.ContainsFunc(assignments.list(), func(assignment repositoryAssignment) bool {
				return assignment.Repository == ref
			}) {
				c.JSON(http.StatusConflict, gin.H{"error": "No se puede eliminar el repositorio porque hay categorías o materiales asociados."})
				return
			}
			updated = slices.Delete(updated, index, index+1)
			status = http.StatusNoContent
		default:
			updated[index] = repo
		}

		if err := store.table.commit(updated); err != nil {
			log.Printf("failed to save repositories: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo guardar el cambio en el repositorio."})
			return
		}
		store.repositories = updated
		if status == http.StatusNoContent {
			c.Status(status)
			return
		}
		c.JSON(status, repo)
	}

	r.POST("/api/repositories", mutate)
	r.PATCH("/api/repositories/:reference", mutate)
	r.DELETE("/api/repositories/:reference", mutate)
}
