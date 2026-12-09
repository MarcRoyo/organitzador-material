package main

import (
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

//go:embed frontend/src/catalog.json
var defaultCatalog []byte

const catalogSchema = `{"type":"struct","fields":[
	{"name":"slug","type":"string","nullable":false,"metadata":{}},
	{"name":"label","type":"string","nullable":false,"metadata":{}},
	{"name":"parent","type":"string","nullable":false,"metadata":{}},
	{"name":"products","type":{"type":"array","elementType":{"type":"struct","fields":[
		{"name":"name","type":"string","nullable":false,"metadata":{}},
		{"name":"reference","type":"string","nullable":false,"metadata":{}},
		{"name":"image","type":"string","nullable":false,"metadata":{}}
	]},"containsNull":false},"nullable":false,"metadata":{}}
]}`

type catalogProduct struct {
	Name      string `json:"name" parquet:"name" binding:"required,max=1000"`
	Reference string `json:"reference" parquet:"reference" binding:"required,max=120"`
	Image     string `json:"image" parquet:"image" binding:"required,max=255"`
}

type catalogSection struct {
	Slug     string           `json:"slug" parquet:"slug" binding:"required,max=80"`
	Label    string           `json:"label" parquet:"label" binding:"required,max=80"`
	Parent   string           `json:"parent,omitempty" parquet:"parent" binding:"max=80"`
	Products []catalogProduct `json:"products,omitempty" parquet:"products,list" binding:"dive"`
}

type catalogStore struct {
	mu       sync.RWMutex
	table    *deltaTable[catalogSection]
	sections []catalogSection
}

var (
	catalogSlug         = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)
	errSectionNotFound  = errors.New("La sección ya no existe.")
	errSectionConflict  = errors.New("Ya existe una sección con esa dirección.")
	errSectionInvalid   = errors.New("Revisa el nombre, la dirección y los datos de las fichas.")
	errSectionParent    = errors.New("Selecciona una categoría principal existente.")
	errSectionWithTiles = errors.New("Elimina primero las subcategorías de esta sección.")
)

func newCatalogStore(path string) (*catalogStore, error) {
	var seed []catalogSection
	if err := json.Unmarshal(defaultCatalog, &seed); err != nil {
		return nil, fmt.Errorf("parse default catalog: %w", err)
	}
	table, sections, err := openPortalTable(path, catalogSchema, seed)
	if err != nil {
		return nil, err
	}
	return &catalogStore{table: table, sections: sections}, nil
}

func (s *catalogStore) list() []catalogSection {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]catalogSection{}, s.sections...)
}

func (s *catalogStore) contains(slug string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return sectionIndex(s.sections, slug) >= 0
}

func sectionIndex(sections []catalogSection, slug string) int {
	return slices.IndexFunc(sections, func(section catalogSection) bool { return section.Slug == slug })
}

func (s *catalogStore) save(section catalogSection, editing bool) error {
	section.Label = strings.TrimSpace(section.Label)
	if section.Label == "" || !catalogSlug.MatchString(section.Slug) {
		return errSectionInvalid
	}
	switch section.Slug {
	case "admin", "api", "assets", "backup", "catalogo", "index", "ping", "repositorios":
		return errSectionInvalid
	}
	references := make(map[string]bool)
	for i, product := range section.Products {
		product.Name = strings.TrimSpace(product.Name)
		product.Reference = strings.TrimSpace(product.Reference)
		product.Image = strings.TrimSpace(product.Image)
		if product.Name == "" || product.Reference == "" || references[product.Reference] ||
			product.Image == "" || product.Image == "." || product.Image == ".." ||
			strings.ContainsAny(product.Image, "/\\") {
			return errSectionInvalid
		}
		references[product.Reference] = true
		section.Products[i] = product
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	index := sectionIndex(s.sections, section.Slug)
	if editing && index < 0 {
		return errSectionNotFound
	}
	if !editing && index >= 0 {
		return errSectionConflict
	}
	if editing {
		section.Parent = s.sections[index].Parent
	}
	if section.Parent != "" {
		parent := sectionIndex(s.sections, section.Parent)
		if parent < 0 || s.sections[parent].Parent != "" {
			return errSectionParent
		}
	} else if len(section.Products) > 0 {
		return errSectionInvalid
	}
	updated := slices.Clone(s.sections)
	if editing {
		updated[index] = section
	} else {
		updated = append(updated, section)
	}
	return s.replace(updated)
}

func (s *catalogStore) remove(slug string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if sectionIndex(s.sections, slug) < 0 {
		return errSectionNotFound
	}
	if slices.ContainsFunc(s.sections, func(section catalogSection) bool { return section.Parent == slug }) {
		return errSectionWithTiles
	}
	updated := slices.DeleteFunc(slices.Clone(s.sections), func(section catalogSection) bool { return section.Slug == slug })
	return s.replace(updated)
}

func (s *catalogStore) replace(sections []catalogSection) error {
	if err := s.table.commit(sections); err != nil {
		return err
	}
	s.sections = sections
	return nil
}

func registerCatalogRoutes(r *gin.Engine, store *catalogStore) {
	r.GET("/api/catalog", func(c *gin.Context) { c.JSON(http.StatusOK, store.list()) })
	mutations := r.Group("/api/catalog")
	mutations.POST("", func(c *gin.Context) { saveSection(c, store, false) })
	mutations.PUT("/:slug", func(c *gin.Context) { saveSection(c, store, true) })
	mutations.DELETE("/:slug", func(c *gin.Context) {
		if err := store.remove(c.Param("slug")); err != nil {
			catalogError(c, err)
			return
		}
		c.Status(http.StatusNoContent)
	})
}

func saveSection(c *gin.Context, store *catalogStore, editing bool) {
	var section catalogSection
	if err := c.ShouldBindJSON(&section); err != nil || (editing && section.Slug != c.Param("slug")) {
		catalogError(c, errSectionInvalid)
		return
	}
	if err := store.save(section, editing); err != nil {
		catalogError(c, err)
		return
	}
	status := http.StatusCreated
	if editing {
		status = http.StatusNoContent
	}
	c.Status(status)
}

func catalogError(c *gin.Context, err error) {
	switch err {
	case errSectionInvalid, errSectionParent:
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
	case errSectionNotFound:
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errSectionConflict, errSectionWithTiles:
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	default:
		log.Printf("failed to save catalog: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo guardar el catálogo."})
	}
}
