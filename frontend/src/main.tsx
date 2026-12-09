import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  DoorOpen,
  Grid2X2,
  MapPin,
  Package,
  PackagePlus,
  Plus,
  Search,
  Snowflake,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { catalogSections } from "./catalog";
import "./styles.css";

type Material = {
  id: string;
  name: string;
  category: string;
  reference?: string;
  quantity: number;
  unit?: string;
  location?: string;
  notes?: string;
  created_at: string;
};

const categoryLinks = [
  { label: "Climatización", href: "/climatizacion", Icon: Snowflake },
  { label: "Fontanería", href: "/fontaneria", Icon: Wrench },
  { label: "Electrodomésticos", href: "/electrodomesticos", Icon: Zap },
  { label: "Puertas y ventanas", href: "/portes-finestres", Icon: DoorOpen },
];

const catalogItems = [
  { name: "Tapones de radiador", href: "/accesorios-radiadores", image: "taponesradiador.jpg", category: "Climatización" },
  { name: "Válvula de palomilla", href: "/griferia-paso", image: "valvulapalomilla.jpeg", category: "Fontanería" },
  { name: "Racor de latón", href: "/accesorios-fontaneria", image: "racor38.webp", category: "Fontanería" },
  { name: "Flexos de ducha", href: "/latiguillos", image: "flexos-ducha.jpeg", category: "Fontanería" },
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short" }).format(new Date(value));
}

type PortalLayoutProps = {
  activeCategory?: string;
  apiError?: string;
  breadcrumb: ReactNode;
  catalog?: boolean;
  currentCategory?: boolean;
  children: ReactNode;
};

function PortalLayout({ activeCategory, apiError, breadcrumb, catalog, currentCategory, children }: PortalLayoutProps) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Organitzador Material, inicio">
          <span className="brand-mark"><Boxes size={22} strokeWidth={2.2} /></span>
          <span className="brand-name">organitzador<span>material</span></span>
        </a>

        <div className="sidebar-group">
          <p className="sidebar-label">ESPACIO DE TRABAJO</p>
          <a className={activeCategory || catalog ? "nav-link" : "nav-link is-active"} aria-current={catalog ? undefined : "page"} href="/">
            <Grid2X2 size={18} /><span>Resumen</span><ChevronRight className="nav-chevron" size={15} />
          </a>
        </div>

        <div className="sidebar-group category-nav">
          <p className="sidebar-label">CATÁLOGO</p>
          {categoryLinks.map(({ label, href, Icon }) => (
            <a className={activeCategory === href ? "nav-link is-active" : "nav-link"} aria-current={activeCategory === href ? (currentCategory ? "page" : "location") : undefined} href={href} key={href}>
              <Icon size={18} /><span>{label}</span><ArrowUpRight className="nav-external" size={14} />
            </a>
          ))}
        </div>

        {!catalog && <div className="sidebar-bottom">
          <div className="connection-state">
            {apiError ? <CircleAlert size={16} /> : <CircleCheck size={16} />}
            <span>{apiError ? "API sin conexión" : "Inventario conectado"}</span>
          </div>
          <span className="sidebar-version">PORTAL DE MATERIAL · v1.0</span>
        </div>}
      </aside>

      <main className="main-area">
        <div className={catalog ? "topbar catalog-topbar" : "topbar"}>
          <div className="breadcrumb">{breadcrumb}</div>
          <div className="topbar-right">
            <span className="workspace-chip"><span className="workspace-dot" /> Almacén principal</span>
            <span className="avatar" aria-label="Usuario">M</span>
          </div>
        </div>

        <div className="page-content">
          {children}
          <footer className="page-footer"><span>Organitzador Material</span><span>INVENTARIO DE TALLER <span className="footer-separator">/</span> 2026</span></footer>
        </div>
      </main>
    </div>
  );
}

function Inventory() {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Todas las categorías");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  async function loadMaterials() {
    setLoading(true);
    try {
      const response = await fetch("/api/materials");
      if (!response.ok) throw new Error("No se pudo conectar con el inventario.");
      const records = (await response.json()) as Material[];
      setMaterials(Array.isArray(records) ? records : []);
      setApiError("");
    } catch (error) {
      setApiError(error instanceof Error ? error.message : "Error al cargar los materiales.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMaterials();
  }, []);

  const categoryOptions = [...new Set([...categoryLinks.map((item) => item.label), ...materials.map((item) => item.category)])];
  const filteredMaterials = materials
    .filter((material) => categoryFilter === "Todas las categorías" || material.category === categoryFilter)
    .filter((material) => `${material.name} ${material.reference ?? ""} ${material.location ?? ""} ${material.category}`.toLowerCase().includes(search.toLowerCase()))
    .sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at));
  const totalUnits = materials.reduce((sum, material) => sum + material.quantity, 0);
  const categoriesInUse = new Set(materials.map((material) => material.category)).size;
  const withoutLocation = materials.filter((material) => !material.location?.trim()).length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const formData = new FormData(event.currentTarget);
    const payload = {
      name: String(formData.get("name") ?? "").trim(),
      category: String(formData.get("category") ?? ""),
      reference: String(formData.get("reference") ?? "").trim(),
      quantity: Number(formData.get("quantity") ?? 0),
      unit: String(formData.get("unit") ?? "unidades"),
      location: String(formData.get("location") ?? "").trim(),
      notes: String(formData.get("notes") ?? "").trim(),
    };

    try {
      const response = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("No se pudo guardar el material.");
      const created = (await response.json()) as Material;
      setMaterials((current) => [created, ...current]);
      setFormOpen(false);
      setNotice("Material añadido al inventario");
      window.setTimeout(() => setNotice(""), 3500);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Error al guardar el material.");
      window.setTimeout(() => setNotice(""), 4500);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PortalLayout apiError={apiError} breadcrumb={<><span>Inventario</span><ChevronRight size={15} /><strong>Resumen</strong></>}>
          <header className="page-heading">
            <div>
              <p className="eyebrow">CONTROL DE ALMACÉN <span>·</span> {new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toUpperCase()}</p>
              <h1>Inventario <span>en orden.</span></h1>
              <p className="page-subtitle">Todo el material del taller, en un solo lugar.</p>
            </div>
            <button className="primary-button" onClick={() => setFormOpen(true)} type="button">
              <Plus size={18} strokeWidth={2.5} /> Nuevo material
            </button>
          </header>

          {apiError && (
            <div className="error-banner" role="alert">
              <CircleAlert size={18} /><span>{apiError}</span>
              <button onClick={() => void loadMaterials()} type="button">Reintentar</button>
            </div>
          )}

          <section aria-label="Resumen del inventario" className="metrics-grid">
            <article className="metric-card metric-accent">
              <div className="metric-top"><span>Referencias</span><span className="metric-icon"><Package size={18} /></span></div>
              <strong>{loading ? "—" : materials.length.toLocaleString("es-ES")}</strong>
              <small>materiales registrados</small>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span>Unidades disponibles</span><span className="metric-icon icon-mint"><Boxes size={18} /></span></div>
              <strong>{loading ? "—" : totalUnits.toLocaleString("es-ES")}</strong>
              <small>en todas las referencias</small>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span>Categorías activas</span><span className="metric-icon icon-coral"><Grid2X2 size={18} /></span></div>
              <strong>{loading ? "—" : categoriesInUse.toLocaleString("es-ES")}</strong>
              <small>con material registrado</small>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span>Ubicación pendiente</span><span className="metric-icon icon-yellow"><MapPin size={18} /></span></div>
              <strong>{loading ? "—" : withoutLocation.toLocaleString("es-ES")}</strong>
              <small>referencias sin asignar</small>
            </article>
          </section>

          <div className="content-grid">
            <section className="panel inventory-panel">
              <div className="panel-heading">
                <div>
                  <p className="section-kicker">REGISTRO</p>
                  <h2>Materiales recientes <span className="count-pill">{materials.length}</span></h2>
                </div>
                <button className="text-button" onClick={() => void loadMaterials()} type="button" title="Actualizar inventario">
                  <ArrowDownRight size={16} /> Actualizar
                </button>
              </div>
              <div className="table-tools">
                <label className="search-field">
                  <Search size={17} />
                  <input aria-label="Buscar material" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nombre, referencia o ubicación" value={search} />
                  {search && <button aria-label="Limpiar búsqueda" onClick={() => setSearch("")} type="button"><X size={15} /></button>}
                </label>
                <label className="select-field">
                  <span className="sr-only">Filtrar por categoría</span>
                  <select onChange={(event) => setCategoryFilter(event.target.value)} value={categoryFilter}>
                    <option>Todas las categorías</option>
                    {categoryOptions.map((category) => <option key={category}>{category}</option>)}
                  </select>
                  <ChevronDown size={15} />
                </label>
              </div>

              <div className="table-scroll">
                <table className="inventory-table">
                  <thead><tr><th>Material</th><th>Categoría</th><th>Referencia</th><th>Stock</th><th>Ubicación</th><th>Alta</th></tr></thead>
                  <tbody>
                    {filteredMaterials.map((material) => (
                      <tr key={material.id}>
                        <td data-label="Material"><span className="material-name">{material.name}</span>{material.notes && <span className="material-notes">{material.notes}</span>}</td>
                        <td data-label="Categoría"><span className="category-tag">{material.category}</span></td>
                        <td data-label="Referencia"><span className="reference-value">{material.reference || "—"}</span></td>
                        <td data-label="Stock"><span className="stock-value">{material.quantity} <small>{material.unit || "uds."}</small></span></td>
                        <td data-label="Ubicación"><span className="location-value"><MapPin size={13} />{material.location || "Sin asignar"}</span></td>
                        <td data-label="Alta"><span className="date-value">{formatDate(material.created_at)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!loading && filteredMaterials.length === 0 && (
                  <div className="empty-state">
                    <span className="empty-icon"><PackagePlus size={23} /></span>
                    <strong>{materials.length === 0 ? "Aún no hay materiales" : "No hay resultados"}</strong>
                    <span>{materials.length === 0 ? "Añade una referencia para empezar el registro." : "Prueba con otro término o categoría."}</span>
                    {materials.length === 0 && <button className="inline-action" onClick={() => setFormOpen(true)} type="button">Añadir primer material <ArrowUpRight size={14} /></button>}
                  </div>
                )}
                {loading && <div className="loading-state">Cargando inventario…</div>}
              </div>
              <footer className="table-footer"><span>Mostrando {filteredMaterials.length} de {materials.length} referencias</span><span className="sync-label"><Check size={14} /> Sincronizado</span></footer>
            </section>

            <aside className="catalog-panel">
              <div className="panel-heading catalog-heading">
                <div><p className="section-kicker">PIEZAS DEL CATÁLOGO</p><h2>Acceso rápido</h2></div>
                <a aria-label="Abrir catálogo" className="round-link" href="/catalogo"><ArrowUpRight size={17} /></a>
              </div>
              <div className="catalog-list">
                {catalogItems.map((item, index) => (
                  <a className="catalog-item" href={item.href} key={item.name}>
                    <span className={`catalog-image catalog-image-${index + 1}`}><img alt="" loading="lazy" src={`/assets/img/${item.image}`} /></span>
                    <span className="catalog-copy"><strong>{item.name}</strong><small>{item.category}</small></span>
                    <ArrowUpRight className="catalog-arrow" size={15} />
                  </a>
                ))}
              </div>
              <a className="all-catalog-link" href="/catalogo">Explorar catálogo <ArrowUpRight size={15} /></a>
              <div className="catalog-note"><span className="note-mark"><Package size={17} /></span><span><strong>Catálogo técnico</strong><small>Accesorios y referencias del taller</small></span></div>
            </aside>
          </div>

      </PortalLayout>

      {formOpen && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
          <section aria-labelledby="form-title" aria-modal="true" className="material-dialog" role="dialog">
            <header className="dialog-header">
              <div><p className="section-kicker">NUEVA REFERENCIA</p><h2 id="form-title">Añadir material</h2></div>
              <button aria-label="Cerrar formulario" className="close-button" onClick={() => setFormOpen(false)} type="button"><X size={19} /></button>
            </header>
            <form className="material-form" onSubmit={handleSubmit}>
              <label className="form-field form-full"><span>Nombre del material <b>*</b></span><input autoFocus maxLength={120} name="name" placeholder="Ej. Válvula de paso" required /></label>
              <label className="form-field"><span>Categoría <b>*</b></span><select defaultValue="Fontanería" name="category" required>{categoryLinks.map((item) => <option key={item.label}>{item.label}</option>)}</select></label>
              <label className="form-field"><span>Referencia</span><input maxLength={120} name="reference" placeholder="Ej. VP-38" /></label>
              <label className="form-field"><span>Cantidad</span><input defaultValue="1" min="0" name="quantity" type="number" /></label>
              <label className="form-field"><span>Unidad</span><select defaultValue="unidades" name="unit"><option>unidades</option><option>cajas</option><option>metros</option><option>pares</option></select></label>
              <label className="form-field form-full"><span>Ubicación</span><input maxLength={120} name="location" placeholder="Ej. Estantería B · Nivel 2" /></label>
              <label className="form-field form-full"><span>Notas</span><textarea maxLength={1000} name="notes" placeholder="Detalles útiles para el equipo" rows={3} /></label>
              <div className="form-actions"><button className="cancel-button" onClick={() => setFormOpen(false)} type="button">Cancelar</button><button className="primary-button" disabled={saving} type="submit"><Plus size={17} />{saving ? "Guardando…" : "Guardar material"}</button></div>
            </form>
          </section>
        </div>
      )}

      {notice && <div className="toast" role="status"><CircleCheck size={18} />{notice}</div>}
    </>
  );
}

function Catalog() {
  const path = window.location.pathname.replace(/\/$/, "");
  const category = categoryLinks.find(({ href }) =>
    href === path || catalogSections[href.slice(1)].some(({ slug }) => `/${slug}` === path),
  );
  const sections = category ? catalogSections[category.href.slice(1)] : [];
  const section = sections.find(({ slug }) => `/${slug}` === path);
  const title = section?.label ?? category?.label ?? "Catálogo";

  useEffect(() => {
    document.title = `Organitzador Material | ${title}`;
  }, [title]);

  const breadcrumb = category ? (
    <>
      <a href="/catalogo">Catálogo</a><ChevronRight aria-hidden="true" size={15} />
      {section ? (
        <><a href={category.href}>{category.label}</a><ChevronRight aria-hidden="true" size={15} /><strong>{title}</strong></>
      ) : <strong>{title}</strong>}
    </>
  ) : <strong>Catálogo</strong>;

  return (
    <PortalLayout activeCategory={category?.href} breadcrumb={breadcrumb} catalog currentCategory={!section}>
      <header className="page-heading"><h1>{title}</h1></header>

      {!category && (
        <div className="catalog-grid">
          {categoryLinks.map(({ href, label, Icon }) => (
            <a className="catalog-tile" href={href} key={href}>
              <span className="metric-icon"><Icon aria-hidden="true" size={20} /></span>
              <strong>{label}</strong>
              <ChevronRight aria-hidden="true" className="tile-chevron" size={18} />
            </a>
          ))}
        </div>
      )}

      {category && !section && (
        <div className="catalog-grid">
          {sections.map(({ slug, label, products }) => products ? (
            <a className="catalog-tile" href={`/${slug}`} key={slug}>
              <span className="metric-icon"><category.Icon aria-hidden="true" size={20} /></span>
              <strong>{label}</strong>
              <ChevronRight aria-hidden="true" className="tile-chevron" size={18} />
            </a>
          ) : (
            <div className="catalog-tile catalog-tile-empty" key={slug}>
              <span className="metric-icon"><category.Icon aria-hidden="true" size={20} /></span>
              <span><strong>{label}</strong><small>Sin fichas disponibles</small></span>
            </div>
          ))}
        </div>
      )}

      {section?.products && (
        <div className="catalog-grid">
          {section.products.map(({ name, reference, image }) => (
            <article className="catalog-product" key={reference}>
              <img alt="" loading="lazy" src={`/assets/img/${encodeURIComponent(image)}`} />
              <div><h2>{name}</h2><p>Referencia <code>{reference}</code></p></div>
            </article>
          ))}
        </div>
      )}
    </PortalLayout>
  );
}

function App() {
  return window.location.pathname === "/" ? <Inventory /> : <Catalog />;
}

export default App;

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing app root element");
createRoot(rootElement).render(<App />);
