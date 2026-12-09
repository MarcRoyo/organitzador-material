import { useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { CatalogProduct, CatalogSection } from "./catalog";

import { materialClassification, repositoryFor, useMaterials, type Material, type Repository } from "./inventory";

type AdminProps = {
  sections: CatalogSection[];
  repositories: Repository[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
};

function slugFromLabel(label: string) {
  return label.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function Admin({ sections, repositories, loading, error, reload }: AdminProps) {
  const [draft, setDraft] = useState<CatalogSection>();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const editor = useRef<HTMLFormElement>(null);
  const categories = sections.filter(({ parent }) => !parent);

  function open(section: CatalogSection, isEditing: boolean) {
    setDraft(section);
    setEditing(isEditing);
    setMessage("");
    setFailure("");
    requestAnimationFrame(() => {
      editor.current?.scrollIntoView({ block: "nearest" });
      editor.current?.querySelector("input")?.focus({ preventScroll: true });
    });
  }

  function updateProduct(index: number, patch: Partial<CatalogProduct>) {
    setDraft((current) => current && {
      ...current,
      products: current.products?.map((product, position) => position === index ? { ...product, ...patch } : product),
    });
  }

  async function mutate(url: string, method: string, success: string, body?: CatalogSection) {
    setSaving(true);
    setMessage("");
    setFailure("");
    try {
      const response = await fetch(url, {
        method,
        ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error || "No se pudo guardar el cambio.");
      }
      setDraft(undefined);
      setMessage(success);
      await reload();
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : "No se pudo guardar el cambio.");
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    if (editing) {
      void mutate(`/api/catalog/${draft.slug}`, "PUT", "Sección actualizada.", draft);
    } else {
      void mutate("/api/catalog", "POST", "Sección creada.", draft);
    }
  }

  function remove(section: CatalogSection) {
    if (window.confirm(`¿Eliminar «${section.label}» y sus fichas?`)) {
      void mutate(`/api/catalog/${section.slug}`, "DELETE", "Sección eliminada.");
    }
  }

  function row(section: CatalogSection) {
    const hasChildren = sections.some(({ parent }) => parent === section.slug);
    return (
      <li className={section.parent ? "admin-row admin-child" : "admin-row"} key={section.slug}>
        <a href={`/${section.slug}`}>{section.label}</a>
        <div className="admin-actions">
          <button className="text-button" disabled={saving} onClick={() => open(section, true)} type="button" aria-label={`Editar ${section.label}`}><Pencil size={15} /> Editar</button>
          <button className="text-button" disabled={saving || hasChildren} onClick={() => remove(section)} type="button"
            aria-label={hasChildren ? `Elimina primero las subcategorías de ${section.label}` : `Eliminar ${section.label}`}
            title={hasChildren ? "Elimina primero sus subcategorías" : undefined}><Trash2 size={15} /> Eliminar</button>
        </div>
      </li>
    );
  }

  return (
    <>
      <header className="page-heading"><h1>Administración</h1></header>
      <section className="panel admin-panel">
        <div className="panel-heading">
          <h2>Secciones del catálogo</h2>
          <button className="primary-button" disabled={saving || loading || Boolean(error)} onClick={() => open({ slug: "", label: "" }, false)} type="button"><Plus size={17} /> Nueva sección</button>
        </div>
        <div className="admin-content">
          {loading && <p role="status">Cargando catálogo…</p>}
          {error && <p role="alert">{error} <button className="text-button" onClick={() => void reload()} type="button">Reintentar</button></p>}
          {failure && <p className="error-banner" role="alert">{failure}</p>}
          {message && <p role="status">{message}</p>}
          {draft && (
            <form className="section-form" onSubmit={submit} ref={editor}>
              <fieldset disabled={saving}>
                <legend>{editing ? "Editar sección" : "Nueva sección"}</legend>
                <label className="form-field"><span>Nombre</span>
                  <input value={draft.label} maxLength={80} required onChange={(event) => {
                    const label = event.target.value;
                    setDraft({ ...draft, label, slug: editing || draft.slug !== slugFromLabel(draft.label) ? draft.slug : slugFromLabel(label) });
                  }} />
                </label>
                <label className="form-field"><span>Dirección</span>
                  <input value={draft.slug} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" readOnly={editing} required
                    onChange={(event) => setDraft({ ...draft, slug: event.target.value })} />
                </label>
                {!editing && (
                  <label className="form-field"><span>Categoría superior</span>
                    <select value={draft.parent ?? ""} onChange={(event) => setDraft({ ...draft, parent: event.target.value, products: undefined })}>
                      <option value="">Categoría principal</option>
                      {categories.map((category) => <option key={category.slug} value={category.slug}>{category.label}</option>)}
                    </select>
                  </label>
                )}

                {draft.parent && (
                  <div className="section-products">
                    <h3>Fichas</h3>
                    {draft.products?.map((product, index) => (
                      <div className="section-product" key={index}>
                        <label className="form-field"><span>Descripción</span><textarea rows={2} maxLength={1000} value={product.name} required onChange={(event) => updateProduct(index, { name: event.target.value })} /></label>
                        <label className="form-field"><span>Referencia</span><input maxLength={120} value={product.reference} required onChange={(event) => updateProduct(index, { reference: event.target.value })} /></label>
                        <label className="form-field"><span>Archivo de imagen en static/img</span><input maxLength={255} value={product.image} required onChange={(event) => updateProduct(index, { image: event.target.value })} /></label>
                        <button className="text-button" onClick={() => setDraft({ ...draft, products: draft.products?.filter((_, position) => position !== index) })} type="button"><Trash2 size={15} /> Quitar ficha</button>
                      </div>
                    ))}
                    <button className="cancel-button" onClick={() => setDraft({ ...draft, products: [...(draft.products ?? []), { name: "", reference: "", image: "" }] })} type="button">Añadir ficha</button>
                  </div>
                )}
                <div className="form-actions">
                  <button className="cancel-button" onClick={() => setDraft(undefined)} type="button">Cancelar</button>
                  <button className="primary-button" type="submit">{saving ? "Guardando…" : "Guardar sección"}</button>
                </div>
              </fieldset>
            </form>
          )}
          {!loading && !error && !sections.length && <p>Aún no hay secciones.</p>}
          <ul className="admin-sections">
            {categories.flatMap((category) => [row(category), ...sections.filter(({ parent }) => parent === category.slug).map(row)])}
          </ul>
        </div>
      </section>
      <MaterialAdmin sections={sections} repositories={repositories} />
    </>
  );
}

function MaterialAdmin({ sections, repositories }: { sections: CatalogSection[]; repositories: Repository[] }) {
  const { materials, loading, error, reload } = useMaterials();
  const [selectedID, setSelectedID] = useState("");
  const selected = materials.find(({ id }) => id === selectedID);
  return (
    <>
      <MaterialForm sections={sections} repositories={repositories} onSaved={reload} />
      <section className="panel admin-panel">
        <div className="panel-heading"><h2>Asignar ubicación o categoría</h2></div>
        <div className="admin-content">
          {loading && <p role="status">Cargando materiales…</p>}
          {error && <p role="alert">{error}</p>}
          {!loading && !error && !materials.length && <p>Aún no hay materiales registrados.</p>}
          {materials.length > 0 && (
            <label className="form-field"><span>Material existente</span>
              <select value={selectedID} onChange={(event) => setSelectedID(event.target.value)}>
                <option value="">Elige un material</option>
                {materials.map(({ id, name, reference }) => <option key={id} value={id}>{name}{reference ? ` · ${reference}` : ""}</option>)}
              </select>
            </label>
          )}
          {selected && <MaterialForm key={selected.id} material={selected} sections={sections} repositories={repositories} onSaved={reload} />}
        </div>
      </section>
    </>
  );
}

function PlacementFields({ material, sections, repositories }: {
  material?: Material;
  sections: CatalogSection[];
  repositories: Repository[];
}) {
  const initial = material && materialClassification(material, sections);
  const [category, setCategory] = useState(initial?.category?.slug ?? (material?.category ? ":legacy" : ""));
  const [subcategory, setSubcategory] = useState(initial?.subcategory?.slug ?? "");
  const [boxChoice, setBoxChoice] = useState<string>();
  const root = sections.find(({ slug, parent }) => slug === category && !parent);
  const children = sections.filter(({ parent }) => root && parent === root.slug);
  const box = boxChoice ?? (repositoryFor(material?.location, repositories)?.reference ?? (material?.location ? ":other" : ""));

  return (
    <>
      <input type="hidden" name="category" value={root?.label ?? (category === ":legacy" ? material?.category ?? "" : "")} />
      <input type="hidden" name="catalog_section" value={root ? subcategory || root.slug : ""} />
      <label className="form-field"><span>Categoría</span>
        <select required value={category} onChange={(event) => { setCategory(event.target.value); setSubcategory(""); }}>
          <option value="">Elige una categoría</option>
          {material?.category && (!initial?.category || category === ":legacy") && <option value=":legacy">{material.category}</option>}
          {sections.filter(({ parent }) => !parent).map(({ slug, label }) => <option key={slug} value={slug}>{label}</option>)}
        </select>
      </label>
      <label className="form-field"><span>Subcategoría</span>
        <select disabled={!children.length} value={subcategory} onChange={(event) => setSubcategory(event.target.value)}>
          <option value="">Sin subcategoría</option>
          {children.map(({ slug, label }) => <option key={slug} value={slug}>{label}</option>)}
        </select>
      </label>
      <label className="form-field form-full"><span>Repositorio</span>
        <select value={box} onChange={(event) => setBoxChoice(event.target.value)}>
          <option value="">Sin repositorio asignado</option>
          {repositories.map(({ reference, description }) => <option key={reference} value={reference}>{reference} · {description}</option>)}
          <option value=":other">Otra ubicación</option>
        </select>
      </label>
      {box === ":other"
        ? <label className="form-field form-full"><span>Otra ubicación</span><input defaultValue={repositoryFor(material?.location, repositories) ? "" : material?.location} maxLength={120} name="location" /></label>
        : <input name="location" type="hidden" value={box} />}
    </>
  );
}

function MaterialForm({ material, sections, repositories, onSaved }: {
  material?: Material;
  sections: CatalogSection[];
  repositories: Repository[];
  onSaved: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [formVersion, setFormVersion] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([name, value]) => [name, String(value).trim()]));
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(material ? `/api/materials/${encodeURIComponent(material.id)}` : "/api/materials", {
        method: material ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(material ? fields : { ...fields, quantity: Number(fields.quantity) }),
      });
      if (!response.ok) throw new Error();
      await onSaved();
      setFormVersion((current) => current + 1);
      setMessage(material ? "Ubicación y categoría actualizadas." : "Material añadido al inventario.");
    } catch {
      setError("No se pudo guardar el material.");
    } finally {
      setSaving(false);
    }
  }

  const form = (
    <>
      {error && <p className="error-banner" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <form className="material-form" key={formVersion} onSubmit={submit}>
        {!material && <label className="form-field form-full"><span>Nombre del material</span><input maxLength={120} name="name" required /></label>}
        <PlacementFields material={material} sections={sections} repositories={repositories} />
        {!material && <>
          <label className="form-field"><span>Referencia</span><input maxLength={120} name="reference" /></label>
          <label className="form-field"><span>Cantidad</span><input defaultValue="1" min="0" name="quantity" type="number" /></label>
          <label className="form-field"><span>Unidad</span><select defaultValue="unidades" name="unit"><option>unidades</option><option>cajas</option><option>metros</option><option>pares</option></select></label>
          <label className="form-field form-full"><span>Notas</span><textarea maxLength={1000} name="notes" rows={3} /></label>
        </>}
        <div className="form-actions"><button className="primary-button" disabled={saving} type="submit">{!material && <Plus size={17} />}{saving ? "Guardando…" : material ? "Guardar asignación" : "Guardar material"}</button></div>
      </form>
    </>
  );

  return material ? form : (
    <section className="panel admin-panel">
      <div className="panel-heading"><h2>Añadir material</h2></div>
      <div className="admin-content">{form}</div>
    </section>
  );
}
