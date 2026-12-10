package main

import (
	"errors"
	"log"
	"net/http"
	"slices"
	"sync"

	"github.com/gin-gonic/gin"
)

type repositoryAssignment struct {
	Repository  string `json:"repository" parquet:"repository" binding:"required,max=80"`
	Category    string `json:"category" parquet:"category" binding:"required,max=80"`
	Subcategory string `json:"subcategory" parquet:"subcategory" binding:"max=80"`
	Tertiary    string `json:"tertiary" parquet:"tertiary" binding:"max=120"`
}

const assignmentsSchema = `{"type":"struct","fields":[
	{"name":"repository","type":"string","nullable":false,"metadata":{}},
	{"name":"category","type":"string","nullable":false,"metadata":{}},
	{"name":"subcategory","type":"string","nullable":false,"metadata":{}},
	{"name":"tertiary","type":"string","nullable":false,"metadata":{}}
]}`

func initialAssignments() []repositoryAssignment {
	var assignments []repositoryAssignment
	add := func(repository, category, subcategory string, references ...string) {
		for _, reference := range references {
			assignments = append(assignments, repositoryAssignment{
				Repository: repository, Category: category, Subcategory: subcategory, Tertiary: reference,
			})
		}
	}
	add("RP0003", "climatizacion", "accesorios-radiadores", "tapones-radiadores")
	add("RP0003", "climatizacion", "accesorios-caldera-gas", "piezas-caldera")
	add("RP0001", "fontaneria", "wc-mecanismos-cisterna",
		"descargadores-completos", "botones-pulsadores-cisterna", "accesorios-descargadores",
		"descargadores-trozos", "acc-descargadores-grandes")
	add("RP0002", "fontaneria", "sifones-desague",
		"sifon-botella", "sifon-curvo", "enlace-tubos-lisos", "tubo-alargador", "tuercas-pvc",
		"manguitos-pvc-rosca", "enlace-doble-lavadora", "enlace-simple-codo")
	add("RP0002", "fontaneria", "sumideros", "sumideros-sifonicos")
	add("RP0002", "fontaneria", "valvulas-desague", "valvulas-click", "restos-desagues")
	add("RP0001", "fontaneria", "latiguillos", "latiguillos-acero-inoxidable")
	add("RP0003", "fontaneria", "latiguillos",
		"flexos-ducha", "alcachofas-ducha", "latiguillos-lavadora", "tubos-desague-flexible", "soporte-curvo-tubo")
	add("RP0003", "fontaneria", "juntas", "juntas-varias")
	add("RP0002", "fontaneria", "griferia-paso",
		"valvula-palanca", "valvula-palomilla", "llave-mariposa", "llave-globo", "llave-compuerta",
		"llave-bola", "llave-diafragma", "llave-escuadra", "piezas-llave-empotrar")
	add("RP0002", "fontaneria", "evacuacion-agua",
		"tubo-pvc-flexible", "manguitos-pvc-flexibles", "manga-flexible", "tubo-pvc-rigido",
		"manguitos-pvc-desgues-rigidos", "tapon-reduccion-tubos", "mangueras-flexibles-drenaje")
	add("RP0002", "fontaneria", "accesorios-fontaneria",
		"tapon-hexagonal", "racores-laton-34", "racores-laton-38", "adaptador-laton-34-38", "codo-laton-38")
	for _, subcategory := range []string{
		"telefons-fixes", "planxes", "accesorios-congelador", "soportes-pantalla-pared", "microfonos", "mecanismos-elect-antiguos",
	} {
		add("RP0004", "electrodomesticos", subcategory, "")
	}
	return assignments
}

type assignmentStore struct {
	mu          sync.RWMutex
	table       *deltaTable[repositoryAssignment]
	assignments []repositoryAssignment
}

func newAssignmentStore(path string) (*assignmentStore, error) {
	table, assignments, err := openDeltaTable(path, assignmentsSchema, initialAssignments())
	if err != nil {
		return nil, err
	}
	return &assignmentStore{table: table, assignments: assignments}, nil
}

func (s *assignmentStore) list() []repositoryAssignment {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]repositoryAssignment{}, s.assignments...)
}

var (
	errAssignmentExists  = errors.New("Esta asignación ya existe.")
	errAssignmentMissing = errors.New("Esta asignación ya no existe.")
)

func (s *assignmentStore) change(assignment repositoryAssignment, remove bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	index := slices.Index(s.assignments, assignment)
	updated := slices.Clone(s.assignments)
	if remove {
		if index < 0 {
			return errAssignmentMissing
		}
		updated = slices.Delete(updated, index, index+1)
	} else {
		if index >= 0 {
			return errAssignmentExists
		}
		updated = append(updated, assignment)
	}
	if err := s.table.commit(updated); err != nil {
		return err
	}
	s.assignments = updated
	return nil
}

func (a repositoryAssignment) valid(sections []catalogSection, repositories []repository) bool {
	if !slices.ContainsFunc(repositories, func(repo repository) bool { return repo.Reference == a.Repository }) {
		return false
	}
	root := sectionIndex(sections, a.Category)
	if root < 0 || sections[root].Parent != "" {
		return false
	}
	if a.Subcategory == "" {
		return a.Tertiary == ""
	}
	child := sectionIndex(sections, a.Subcategory)
	return child >= 0 && sections[child].Parent == a.Category &&
		(a.Tertiary == "" || slices.ContainsFunc(sections[child].Products, func(product catalogProduct) bool {
			return product.Reference == a.Tertiary
		}))
}

func registerAssignmentRoutes(r *gin.Engine, store *assignmentStore, catalog *catalogStore, repositories *repositoryStore) {
	r.GET("/api/repository-assignments", func(c *gin.Context) { c.JSON(http.StatusOK, store.list()) })
	mutate := func(remove bool) gin.HandlerFunc {
		return func(c *gin.Context) {
			var assignment repositoryAssignment
			if !remove {
				repositories.mu.RLock()
				defer repositories.mu.RUnlock()
			}
			if err := c.ShouldBindJSON(&assignment); err != nil || (!remove && !assignment.valid(catalog.list(), repositories.repositories)) {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Selecciona un repositorio y una ruta válida del catálogo."})
				return
			}
			switch err := store.change(assignment, remove); err {
			case nil:
				if remove {
					c.Status(http.StatusNoContent)
				} else {
					c.JSON(http.StatusCreated, assignment)
				}
			case errAssignmentExists:
				c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			case errAssignmentMissing:
				c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
			default:
				log.Printf("failed to save repository assignment: %v", err)
				c.JSON(http.StatusInternalServerError, gin.H{"error": "No se pudo guardar la asignación."})
			}
		}
	}
	r.POST("/api/repository-assignments", mutate(false))
	r.DELETE("/api/repository-assignments", mutate(true))
}
