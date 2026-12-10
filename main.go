package main

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/goccy/go-yaml"
)

type config struct {
	WebContentPath string `yaml:"web_content_path"`
	DeltaDataPath  string `yaml:"delta_data_path"`
}

func loadConfig(path string) (config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return config{}, fmt.Errorf("read config: %w", err)
	}

	var cfg config
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return config{}, fmt.Errorf("parse config: %w", err)
	}

	cfg.WebContentPath = strings.TrimSpace(os.ExpandEnv(cfg.WebContentPath))
	if cfg.WebContentPath == "" {
		return config{}, fmt.Errorf("web_content_path must resolve to a directory; set WEB_CONTENT_PATH")
	}

	cfg.DeltaDataPath = strings.TrimSpace(os.ExpandEnv(cfg.DeltaDataPath))
	if cfg.DeltaDataPath == "" {
		cfg.DeltaDataPath = filepath.Join(cfg.WebContentPath, "data")
	} else if !filepath.IsAbs(cfg.DeltaDataPath) {
		cfg.DeltaDataPath = filepath.Join(filepath.Dir(path), cfg.DeltaDataPath)
	}
	return cfg, nil
}

func main() {
	cfg, err := loadConfig("config.yml")
	if err != nil {
		log.Fatalf("failed to load config: %v", err)
	}
	contentPath := filepath.Clean(cfg.WebContentPath)
	templatesPath := filepath.Join(contentPath, "templates")
	staticPath := filepath.Join(contentPath, "static")
	if _, err := os.Stat(templatesPath); err != nil {
		log.Fatalf("failed to access templates directory: %v", err)
	}
	if _, err := os.Stat(staticPath); err != nil {
		log.Fatalf("failed to access static directory: %v", err)
	}
	dataPath := os.Getenv("MATERIALS_DATA_PATH")
	if dataPath == "" {
		dataPath = filepath.Join(cfg.DeltaDataPath, "materials.json")
	}
	store, err := newMaterialStore(dataPath)
	if err != nil {
		log.Fatalf("failed to initialize materials store: %v", err)
	}

	catalogPath := os.Getenv("CATALOG_DATA_PATH")
	if catalogPath == "" {
		catalogPath = filepath.Join(filepath.Dir(dataPath), "catalog.json")
	}
	catalog, err := newCatalogStore(catalogPath)
	if err != nil {
		log.Fatalf("failed to initialize catalog: %v", err)
	}

	repositories, err := newRepositoryStore(filepath.Join(filepath.Dir(dataPath), "repositories.delta"))
	if err != nil {
		log.Fatalf("failed to initialize repositories: %v", err)
	}
	assignments, err := newAssignmentStore(filepath.Join(filepath.Dir(dataPath), "repository_assignments.delta"))
	if err != nil {
		log.Fatalf("failed to initialize repository assignments: %v", err)
	}

	backups := backupStore{
		path:         filepath.Join(contentPath, "backups", backupFilename),
		recoveryPath: filepath.Join(filepath.Dir(dataPath), ".restore-pending.json"),
		materials:    store, catalog: catalog, repositories: repositories, assignments: assignments,
	}
	if err := backups.recover(); err != nil {
		log.Fatalf("failed to recover interrupted restore: %v", err)
	}

	// Create a Gin router with default middleware (logger and recovery)
	r := gin.Default()

	// Serve static files (js, css, images) from the configured content directory.
	r.Static("/assets", staticPath)

	// Load HTML templates from the configured content directory.
	r.LoadHTMLGlob(filepath.Join(templatesPath, "*"))

	// Serve the same React entry point for the inventory and catalog pages.
	portalIndex := filepath.Join(staticPath, "portal", "index.html")
	for _, path := range []string{"/", "/catalogo", "/index", "/admin", "/admin/repositorios", "/admin/asignaciones", "/admin/catalogo", "/admin/materiales", "/admin/copias-de-seguridad", "/repositorios"} {
		r.StaticFile(path, portalIndex)
	}
	registerCatalogRoutes(r, catalog)
	registerAssignmentRoutes(r, assignments, catalog, repositories)

	registerRepositoryRoutes(r, repositories, store, assignments)
	registerBackupRoutes(r, backups)
	repositoryPage := func(c *gin.Context) {
		for _, repository := range repositories.list() {
			if repository.Reference == c.Param("reference") {
				c.File(portalIndex)
				return
			}
		}
		c.AbortWithStatus(http.StatusNotFound)
	}
	r.GET("/repositorios/:reference", repositoryPage)
	r.GET("/admin/repositorios/:reference", repositoryPage)

	// Define a simple GET endpoint
	r.GET("/ping", func(c *gin.Context) {
		// Return JSON response
		c.JSON(http.StatusOK, gin.H{
			"message": "pong",
		})
	})
	r.GET("/api/materials", func(c *gin.Context) {
		c.JSON(http.StatusOK, store.List())
	})
	r.POST("/api/materials", func(c *gin.Context) {
		var input newMaterialRequest
		if err := c.ShouldBindJSON(&input); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid material payload"})
			return
		}

		category, valid := catalog.resolveMaterialCategory(input.Category, input.CatalogSection)
		if !valid {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid catalog classification"})
			return
		}
		input.Category = category
		material, err := store.Add(input)
		if err != nil {
			log.Printf("failed to save material: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not save material"})
			return
		}
		c.JSON(http.StatusCreated, material)
	})

	r.PATCH("/api/materials/:id", func(c *gin.Context) {
		var input materialPlacement
		if err := c.ShouldBindJSON(&input); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid material placement"})
			return
		}
		category, valid := catalog.resolveMaterialCategory(input.Category, input.CatalogSection)
		if !valid {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid catalog classification"})
			return
		}
		input.Category = category
		material, err := store.updatePlacement(c.Param("id"), input)
		if errors.Is(err, errMaterialNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "material not found"})
			return
		}
		if err != nil {
			log.Printf("failed to update material placement: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not update material"})
			return
		}
		c.JSON(http.StatusOK, material)
	})

	r.GET("/backup", func(c *gin.Context) {
		c.HTML(http.StatusOK, "backup.html", gin.H{"title": "Organitzador Material - Portal"})
	})
	r.GET("/:name", func(c *gin.Context) {
		if !catalog.contains(c.Param("name")) {
			c.AbortWithStatus(http.StatusNotFound)
			return
		}
		c.File(portalIndex)
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("failed to run server: %v", err)
	}
}
