import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  DatabaseBackup,
  CircleAlert,
  CircleCheck,
  DoorOpen,
  Grid2X2,
  MapPin,
  Maximize2,
  Package,
  PackagePlus,
  Settings,
  Search,
  Snowflake,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { CatalogAdmin, MaterialAdmin } from "./admin";
import { AssignmentAdmin, assignmentTarget, RepositoryLinks, type RepositoryAssignment } from "./assignments";
import { BackupAdmin } from "./backups";
import { productImage, type CatalogProduct, type CatalogSection } from "./catalog";
import { CatalogMaterials, MaterialLocation, materialClassification, useMaterials, type Repository } from "./inventory";
import { Repositories } from "./repositories";
import "./styles.css";

const categoryIcons: Partial<Record<string, typeof Package>> = {
  climatizacion: Snowflake,
  fontaneria: Wrench,
  electrodomesticos: Zap,
  "portes-finestres": DoorOpen,
};

const featuredReferences = [
  "tapones-radiadores",
  "valvula-palomilla",
  "racores-laton-38",
  "flexos-ducha",
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short" }).format(new Date(value));
}

type PortalLayoutProps = {
  categories: CatalogSection[];
  activeCategory?: string;
  admin?: boolean;
  repositoryView?: boolean;
  apiError?: string;
  breadcrumb: ReactNode;
  catalog?: boolean;
  currentCategory?: boolean;
  children: ReactNode;
};

function PortalLayout({ categories, activeCategory, admin, repositoryView, apiError, breadcrumb, catalog, currentCategory, children }: PortalLayoutProps) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Organitzador Material, inicio">
          <span className="brand-mark"><Boxes size={22} strokeWidth={2.2} /></span>
          <span className="brand-name">organitzador<span>material</span></span>
        </a>

        <div className="sidebar-group workspace-group">
          <p className="sidebar-label">ESPACIO DE TRABAJO</p>
          <a className={catalog || admin || repositoryView ? "nav-link" : "nav-link is-active"} aria-current={catalog || admin || repositoryView ? undefined : "page"} href="/">
            <Grid2X2 size={18} /><span>Resumen</span><ChevronRight className="nav-chevron" size={15} />
          </a>
          <a className={repositoryView ? "nav-link is-active" : "nav-link"} aria-current={repositoryView ? "location" : undefined} href="/repositorios">
            <Boxes size={18} /><span>Repositorios</span>
          </a>
        </div>

        <div className="sidebar-group category-nav">
          <p className="sidebar-label">CATÁLOGO</p>
          {categories.map(({ slug, label }) => {
            const Icon = categoryIcons[slug] ?? Package;
            return (
              <a className={activeCategory === slug ? "nav-link is-active" : "nav-link"} aria-current={activeCategory === slug ? (currentCategory ? "page" : "location") : undefined} href={`/${slug}`} key={slug}>
                <Icon size={18} /><span>{label}</span><ArrowUpRight className="nav-external" size={14} />
              </a>
            );
          })}
        </div>

        <div className="sidebar-group admin-nav">
          <a className={admin ? "nav-link is-active" : "nav-link"} aria-current={admin ? "page" : undefined} href="/admin">
            <Settings size={18} /><span>Admin</span>
          </a>
        </div>

        {!catalog && !admin && !repositoryView && <div className="sidebar-bottom">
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

function Inventory({ sections, repositories }: { sections: CatalogSection[]; repositories: Repository[] }) {
  const { materials, loading, error: apiError, reload: loadMaterials } = useMaterials();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Todas las categorías");

  const categories = sections.filter(({ parent }) => !parent);
  const categoryLabel = (material: typeof materials[number]) => materialClassification(material, sections).category?.label ?? material.category;
  const categoryOptions = [...new Set([...categories.map(({ label }) => label), ...materials.map(categoryLabel)])];
  const featured = featuredReferences.flatMap((reference) => {
    const section = sections.find(({ products }) => products?.some((product) => product.reference === reference));
    const product = section?.products?.find((item) => item.reference === reference);
    const category = categories.find(({ slug }) => slug === section?.parent);
    return section && product && category ? [{ product, section, category }] : [];
  });
  const filteredMaterials = materials
    .filter((material) => categoryFilter === "Todas las categorías" || categoryLabel(material) === categoryFilter)
    .filter((material) => `${material.name} ${material.reference ?? ""} ${material.location ?? ""} ${categoryLabel(material)}`.toLowerCase().includes(search.toLowerCase()))
    .sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at));
  const totalUnits = materials.reduce((sum, material) => sum + material.quantity, 0);
  const categoriesInUse = new Set(materials.map((material) => material.category)).size;
  const withoutLocation = materials.filter((material) => !material.location?.trim()).length;

  return (
    <PortalLayout categories={categories} apiError={apiError} breadcrumb={<><span>Inventario</span><ChevronRight size={15} /><strong>Resumen</strong></>}>
          <header className="page-heading">
            <div>
              <p className="eyebrow">CONTROL DE ALMACÉN <span>·</span> {new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toUpperCase()}</p>
              <h1>Inventario <span>en orden.</span></h1>
              <p className="page-subtitle">Todo el material del taller, en un solo lugar.</p>
            </div>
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
                        <td data-label="Categoría"><span className="category-tag">{categoryLabel(material)}</span></td>
                        <td data-label="Referencia"><span className="reference-value">{material.reference || "—"}</span></td>
                        <td data-label="Stock"><span className="stock-value">{material.quantity} <small>{material.unit || "uds."}</small></span></td>
                        <td data-label="Ubicación"><span className="location-value"><MapPin size={13} /><MaterialLocation location={material.location} repositories={repositories} /></span></td>
                        <td data-label="Alta"><span className="date-value">{formatDate(material.created_at)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!loading && filteredMaterials.length === 0 && (
                  <div className="empty-state">
                    <span className="empty-icon"><PackagePlus size={23} /></span>
                    <strong>{materials.length === 0 ? "Aún no hay materiales" : "No hay resultados"}</strong>
                    <span>{materials.length === 0 ? "Consulta las fichas del catálogo mientras el inventario está vacío." : "Prueba con otro término o categoría."}</span>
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
                {featured.map(({ product, section, category }, index) => (
                  <a className="catalog-item" href={`/${section.slug}`} key={product.reference}>
                    <span className={`catalog-image catalog-image-${index + 1}`}><img alt="" loading="lazy" src={productImage(product.image)} /></span>
                    <span className="catalog-copy"><strong>{product.name}</strong><small>{category.label}</small></span>
                    <ArrowUpRight className="catalog-arrow" size={15} />
                  </a>
                ))}
              </div>
              <a className="all-catalog-link" href="/catalogo">Explorar catálogo <ArrowUpRight size={15} /></a>
              <div className="catalog-note"><span className="note-mark"><Package size={17} /></span><span><strong>Catálogo técnico</strong><small>Accesorios y referencias del taller</small></span></div>
            </aside>
          </div>

    </PortalLayout>
  );
}

function ProductViewer({ product, close }: { product: CatalogProduct; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const viewer = dialog.current;
    viewer?.showModal();
    return () => viewer?.close();
  }, []);

  function closeViewer() {
    dialog.current?.close();
    close();
  }

  return (
    <dialog aria-labelledby="product-title" className="product-viewer" ref={dialog} onCancel={(event) => { event.preventDefault(); closeViewer(); }}
      onClick={(event) => { if (event.target === event.currentTarget) closeViewer(); }}>
      <div className="product-viewer-content">
        <button aria-label="Cerrar ficha" className="close-button" onClick={closeViewer} type="button"><X size={21} /></button>
        <img alt={product.name} src={productImage(product.image)} />
        <div className="product-viewer-copy">
          <h2 id="product-title">{product.name}</h2>
          <p>Referencia <code>{product.reference}</code></p>
        </div>
      </div>
    </dialog>
  );
}

function Catalog({ sections, loading, error, repositories, assignments, assignmentsError }: {
  sections: CatalogSection[];
  loading: boolean;
  error: string;
  repositories: Repository[];
  assignments: RepositoryAssignment[];
  assignmentsError: string;
}) {
  const [product, setProduct] = useState<CatalogProduct>();
  const productTrigger = useRef<HTMLButtonElement>(null);
  const path = window.location.pathname.replace(/\/$/, "");
  const categories = sections.filter(({ parent }) => !parent);
  const current = sections.find(({ slug }) => `/${slug}` === path);
  const category = current?.parent ? categories.find(({ slug }) => slug === current.parent) : current;
  const isIndex = path === "/catalogo" || path === "/index";
  const tiles = isIndex ? categories : sections.filter(({ parent }) => current && parent === current.slug);
  const title = current?.label ?? "Catálogo";
  const back = current?.parent ? `/${current.parent}` : current ? "/catalogo" : "/";

  useEffect(() => {
    document.title = `Organitzador Material | ${title}`;
  }, [title]);

  const targetReference = current?.products?.find(({ reference }) =>
    location.hash === `#ficha-${encodeURIComponent(reference)}`,
  )?.reference;
  useEffect(() => {
    if (targetReference) document.getElementById(`ficha-${targetReference}`)?.scrollIntoView({ block: "nearest" });
  }, [targetReference]);

  const breadcrumb = current ? (
    <>
      <a href="/catalogo">Catálogo</a><ChevronRight aria-hidden="true" size={15} />
      {current.parent && category && <><a href={`/${category.slug}`}>{category.label}</a><ChevronRight aria-hidden="true" size={15} /></>}
      <strong>{title}</strong>
    </>
  ) : <strong>Catálogo</strong>;

  return (
    <PortalLayout categories={categories} activeCategory={category?.slug} breadcrumb={breadcrumb} catalog currentCategory={category === current}>
      <a className="back-link" href={back} onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (history.length > 1 && document.referrer.startsWith(`${location.origin}/`) && document.referrer !== location.href) {
          event.preventDefault();
          history.back();
        }
      }}><ArrowLeft aria-hidden="true" size={17} /> Volver</a>
      <header className="page-heading"><h1>{title}</h1></header>

      {loading && <p role="status">Cargando catálogo…</p>}
      {error && <p role="alert">{error}</p>}
      {assignmentsError && <p role="alert">{assignmentsError}</p>}
      {current && category && <RepositoryLinks assignments={assignments} category={category.slug} subcategory={current.parent ? current.slug : undefined} />}
      {!loading && !error && !current && !isIndex && <p>Esta sección ya no está disponible.</p>}
      {!loading && !error && (isIndex || current) && tiles.length === 0 && !current?.products?.length && <p>Sin fichas disponibles.</p>}

      {tiles.length > 0 && (
        <div className="catalog-grid">
          {tiles.map(({ slug, label, parent, products }) => {
            const Icon = categoryIcons[parent ?? slug] ?? Package;
            return (
              <a className="catalog-tile" href={`/${slug}`} key={slug}>
                <span className="metric-icon"><Icon aria-hidden="true" size={20} /></span>
                <span><strong>{label}</strong>{parent && !products?.length && <small>Sin fichas disponibles</small>}</span>
                <ChevronRight aria-hidden="true" className="tile-chevron" size={18} />
              </a>
            );
          })}
        </div>
      )}

      {Boolean(current?.products?.length) && (
        <div className="catalog-grid">
          {current?.products?.map((item) => (
            <div className={item.reference === targetReference ? "catalog-product-entry is-targeted" : "catalog-product-entry"} id={`ficha-${item.reference}`} key={item.reference}>
              <button aria-haspopup="dialog" className="catalog-product" onClick={(event) => { productTrigger.current = event.currentTarget; setProduct(item); }} type="button">
                <img alt="" loading="lazy" src={productImage(item.image)} />
                <span className="catalog-product-copy">
                  <strong>{item.name}</strong>
                  <small>Referencia <code>{item.reference}</code></small>
                  <Maximize2 aria-hidden="true" size={17} />
                </span>
              </button>
              {category && current && <RepositoryLinks assignments={assignments} category={category.slug} subcategory={current.slug} tertiary={item.reference} />}
            </div>
          ))}
        </div>
      )}

      {current && <CatalogMaterials section={current} sections={sections} repositories={repositories} />}
      {product && <ProductViewer product={product} close={() => { setProduct(undefined); productTrigger.current?.focus(); }} />}
    </PortalLayout>
  );
}

const adminSections = [
  { path: "/admin/repositorios", title: "Administrar repositorios", Icon: Boxes },
  { path: "/admin/asignaciones", title: "Asignaciones de repositorios al catálogo", Icon: MapPin },
  { path: "/admin/catalogo", title: "Administración del catálogo", Icon: Grid2X2 },
  { path: "/admin/materiales", title: "Administrar materiales", Icon: Package },
  { path: "/admin/copias-de-seguridad", title: "Copias de seguridad", Icon: DatabaseBackup },
];

function App() {
  const [sections, setSections] = useState<CatalogSection[]>([]);
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [repositoriesLoading, setRepositoriesLoading] = useState(true);
  const [repositoriesError, setRepositoriesError] = useState("");
  const [assignments, setAssignments] = useState<RepositoryAssignment[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const path = window.location.pathname.replace(/\/$/, "");

  async function loadCatalog() {
    try {
      const response = await fetch("/api/catalog");
      if (!response.ok) throw new Error("No se pudo cargar el catálogo.");
      setSections(await response.json() as CatalogSection[]);
      setError("");
    } catch {
      setError("No se pudo cargar el catálogo.");
    } finally {
      setLoading(false);
    }
  }

  async function loadAssignments() {
    try {
      const response = await fetch("/api/repository-assignments");
      if (!response.ok) throw new Error();
      setAssignments(await response.json() as RepositoryAssignment[]);
      setAssignmentsError("");
    } catch {
      setAssignmentsError("No se pudieron cargar las asignaciones del catálogo.");
    } finally {
      setAssignmentsLoading(false);
    }
  }

  useEffect(() => { void loadCatalog(); void loadAssignments(); }, []);

  useEffect(() => {
    fetch("/api/repositories")
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setRepositories(await response.json() as Repository[]);
      })
      .catch(() => setRepositoriesError("No se pudieron cargar los repositorios."))
      .finally(() => setRepositoriesLoading(false));
  }, []);

  if (path === "") return <Inventory sections={sections} repositories={repositories} />;
  const visibleAssignments = assignments.filter((assignment) => assignmentTarget(assignment, sections).available);
  if (path === "/repositorios" || path.startsWith("/repositorios/")) {
    const repository = repositories.find(({ reference }) => path === `/repositorios/${reference}`);
    const title = repository?.reference ?? "Repositorios";
    return (
      <PortalLayout repositoryView categories={sections.filter(({ parent }) => !parent)} breadcrumb={repository
        ? <><a href="/repositorios">Repositorios</a><ChevronRight aria-hidden="true" size={15} /><strong>{title}</strong></>
        : <strong>Repositorios</strong>}>
        {repository && <a className="back-link" href="/repositorios"><ArrowLeft aria-hidden="true" size={17} /> Volver a repositorios</a>}
        <header className="page-heading"><div><h1>{title}</h1>{repository && <p className="page-subtitle" lang="ca">{repository.description}</p>}</div></header>
        {repositoriesLoading ? <p role="status">Cargando repositorios…</p> : repositoriesError ? <p role="alert">{repositoriesError}</p> :
          path !== "/repositorios" && !repository ? <p>Este repositorio no está disponible.</p> :
          <Repositories repositories={repositories} repository={repository} sections={sections} assignments={visibleAssignments} />}
        {assignmentsError && <p role="alert">{assignmentsError}</p>}
      </PortalLayout>
    );
  }
  if (path === "/admin" || path.startsWith("/admin/")) {
    const repositorySection = adminSections[0];
    const repositoryDetail = path.startsWith(`${repositorySection.path}/`);
    const section = repositoryDetail ? repositorySection : adminSections.find((entry) => entry.path === path);
    const repository = repositoryDetail
      ? repositories.find(({ reference }) => path === `${repositorySection.path}/${reference}`)
      : undefined;
    const title = repository?.reference ?? section?.title ?? "Administración";
    const back = repositoryDetail ? repositorySection.path : "/admin";

    return (
      <PortalLayout admin categories={sections.filter(({ parent }) => !parent)} breadcrumb={section
        ? <><a href="/admin">Admin</a><ChevronRight aria-hidden="true" size={15} />
          {repositoryDetail && <><a href={repositorySection.path}>{repositorySection.title}</a><ChevronRight aria-hidden="true" size={15} /></>}
          <strong aria-current="page">{repositoryDetail && !repository ? "Repositorio" : title}</strong></>
        : <strong>Admin</strong>}>
        {section && <a className="back-link" href={back}><ArrowLeft aria-hidden="true" size={17} /> {repositoryDetail ? "Volver a repositorios" : "Volver a Admin"}</a>}
        <header className="page-heading"><div><h1>{title}</h1>{repository && <p className="page-subtitle" lang="ca">{repository.description}</p>}</div></header>
        {path === "/admin" && (
          <div className="catalog-grid">
            {adminSections.map(({ path, title, Icon }) => (
              <a className="catalog-tile" href={path} key={path}>
                <span className="metric-icon"><Icon aria-hidden="true" size={20} /></span>
                <span><strong>{title}</strong></span>
                <ChevronRight className="tile-chevron" aria-hidden="true" size={18} />
              </a>
            ))}
          </div>
        )}
        {section === repositorySection && (
          repositoriesLoading ? <p role="status">Cargando repositorios…</p> :
          repositoriesError ? <p role="alert">{repositoriesError}</p> :
          repositoryDetail && !repository ? <p>Este repositorio no está disponible.</p> :
          <Repositories admin repositories={repositories} repository={repository} sections={sections} assignments={visibleAssignments} />
        )}
        {path === "/admin/asignaciones" && (
          <AssignmentAdmin assignments={assignments} sections={sections} repositories={repositories}
            loading={loading || assignmentsLoading || repositoriesLoading} error={assignmentsError || error || repositoriesError} reload={loadAssignments} />
        )}
        {path === "/admin/catalogo" && <CatalogAdmin sections={sections} loading={loading} error={error} reload={loadCatalog} />}
        {path === "/admin/copias-de-seguridad" && <BackupAdmin />}
        {path === "/admin/materiales" && (
          loading || repositoriesLoading ? <p role="status">Cargando datos de administración…</p> :
          error || repositoriesError ? <p role="alert">{error || repositoriesError}</p> :
          <MaterialAdmin sections={sections} repositories={repositories} />
        )}
      </PortalLayout>
    );
  }
  return <Catalog sections={sections} loading={loading} error={error} repositories={repositories} assignments={visibleAssignments} assignmentsError={assignmentsError} />;
}

export default App;

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing app root element");
createRoot(rootElement).render(<App />);
