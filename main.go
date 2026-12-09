package main

import (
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
		dataPath = filepath.Join(contentPath, "data", "materials.json")
	}
	store, err := newMaterialStore(dataPath)
	if err != nil {
		log.Fatalf("failed to initialize materials store: %v", err)
	}

	// Create a Gin router with default middleware (logger and recovery)
	r := gin.Default()

	// Serve static files (js, css, images) from the configured content directory.
	r.Static("/assets", staticPath)

	// Load HTML templates from the configured content directory.
	r.LoadHTMLGlob(filepath.Join(templatesPath, "*"))

	// Serve the same React entry point for the inventory and catalog pages.
	portalIndex := filepath.Join(staticPath, "portal", "index.html")
	for _, path := range []string{
		"/", "/catalogo", "/index",
		"/climatizacion", "/electrodomesticos", "/fontaneria", "/portes-finestres",
		"/accesorios-caldera-gas", "/accesorios-fontaneria", "/accesorios-radiadores",
		"/evacuacion-agua", "/griferia-paso", "/juntas", "/latiguillos",
		"/sifones-desague", "/sumideros", "/valvulas-desague", "/wc-mecanismos-cisterna",
	} {
		r.StaticFile(path, portalIndex)
	}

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

		material, err := store.Add(input)
		if err != nil {
			log.Printf("failed to save material: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not save material"})
			return
		}
		c.JSON(http.StatusCreated, material)
	})

	r.GET("/:name", func(c *gin.Context) {
		name := c.Param("name") + ".html"
		if _, err := os.Stat(filepath.Join(templatesPath, name)); os.IsNotExist(err) {
			c.AbortWithStatus(http.StatusNotFound)
			return
		}
		c.HTML(http.StatusOK, name, gin.H{
			"title": "Organitzador Material - Portal",
		})
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("failed to run server: %v", err)
	}
}
