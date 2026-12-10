import { useState, type FormEvent } from "react";
import { Boxes, ChevronRight } from "lucide-react";
import { assignmentKey, assignmentTarget, type RepositoryAssignment } from "./assignments";
import type { CatalogSection } from "./catalog";
import { MaterialList, materialClassification, repositoryFor, useMaterials, type Material, type Repository } from "./inventory";

type MaterialGroup = { label: string; slug?: string; materials: Material[] };
type CategoryGroup = { label: string; slug?: string; groups: Map<string, MaterialGroup> };

function groupContents(materials: Material[], sections: CatalogSection[]) {
  const categories = new Map<string, CategoryGroup>();
  for (const material of materials) {
    const { category, subcategory } = materialClassification(material, sections);
    const categoryKey = category?.slug ?? `label:${material.category}`;
    let entry = categories.get(categoryKey);
    if (!entry) {
      entry = { label: category?.label ?? (material.category || "Sin categoría"), slug: category?.slug, groups: new Map() };
      categories.set(categoryKey, entry);
    }
    const groupKey = subcategory?.slug ?? "";
    let group = entry.groups.get(groupKey);
    if (!group) {
      group = { label: subcategory?.label ?? "Sin subcategoría asignada", slug: subcategory?.slug, materials: [] };
      entry.groups.set(groupKey, group);
    }
    group.materials.push(material);
  }
  return categories;
}

const repositoryAdminPath = "/admin/repositorios";

function RepositoryActions({ repository }: { repository?: Repository }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endpoint = repository ? `/api/repositories/${encodeURIComponent(repository.reference)}` : "/api/repositories";

  async function save(method: "POST" | "PATCH" | "DELETE", data?: FormData) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method,
        ...(data && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(data)) }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "No se pudo completar la operación.");
      }
      window.location.assign(method === "PATCH" && repository ? `${repositoryAdminPath}/${repository.reference}` : repositoryAdminPath);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo completar la operación.");
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(repository ? "PATCH" : "POST", new FormData(event.currentTarget));
  }

  return (
    <section className="panel repository-panel">
      <div className="admin-content">
        <div className="form-actions">
          <button className="primary-button" type="button" disabled={busy} aria-expanded={editing}
            onClick={() => { setEditing(!editing); setError(""); }}>
            {editing ? "Cancelar" : repository ? "Editar repositorio" : "Añadir repositorio"}
          </button>
          {repository && !editing && (
            <button className="text-button" type="button" disabled={busy} onClick={() => {
              if (window.confirm(`¿Eliminar el repositorio ${repository.reference}?`)) void save("DELETE");
            }}>Eliminar repositorio</button>
          )}
        </div>
        {editing && (
          <form className="material-form" onSubmit={submit}>
            {!repository && (
              <label className="form-field"><span>Referencia</span>
                <input name="reference" required maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9_\-]*" />
              </label>
            )}
            <label className="form-field"><span>Descripción</span>
              <input name="description" required maxLength={1000} defaultValue={repository?.description} />
            </label>
            <div className="form-actions">
              <button className="primary-button" type="submit" disabled={busy}>Guardar repositorio</button>
            </div>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}

export function Repositories({ repositories, repository, sections, assignments, admin = false }: {
  repositories: Repository[];
  repository?: Repository;
  sections: CatalogSection[];
  assignments: RepositoryAssignment[];
  admin?: boolean;
}) {
  const { materials, loading, error } = useMaterials();
  const contents = new Map<string, Material[]>();
  for (const material of materials) {
    const box = repositoryFor(material.location, repositories);
    if (box) {
      const items = contents.get(box.reference) ?? [];
      items.push(material);
      contents.set(box.reference, items);
    }
  }

  if (!repository) {
    return (
      <>
        {admin && <RepositoryActions />}
        {error && <p role="alert">{error}</p>}
        <div className="catalog-grid">
          {repositories.map(({ reference, description }) => {
            const count = contents.get(reference)?.length ?? 0;
            const assignmentCount = assignments.filter((assignment) => assignment.repository === reference).length;
            return (
              <a className="catalog-tile repository-tile" href={`${admin ? repositoryAdminPath : "/repositorios"}/${reference}`} key={reference}>
                <span className="metric-icon"><Boxes aria-hidden="true" size={20} /></span>
                <span><strong>{reference}</strong><small lang="ca">{description}</small>
                  {assignmentCount > 0 && <small>{assignmentCount} {assignmentCount === 1 ? "asignación de catálogo" : "asignaciones de catálogo"}</small>}
                  {!loading && !error && <small>{count} {count === 1 ? "material registrado" : "materiales registrados"}</small>}
                </span>
                <ChevronRight className="tile-chevron" aria-hidden="true" size={18} />
              </a>
            );
          })}
        </div>
      </>
    );
  }

  const groups = groupContents(contents.get(repository.reference) ?? [], sections);
  const rules = assignments.filter((assignment) => assignment.repository === repository.reference);

  return (
    <>
      {admin && <RepositoryActions repository={repository} />}
      {rules.length > 0 && (
        <section className="panel repository-panel">
          <div className="panel-heading"><h2>Asignaciones del catálogo</h2></div>
          <div className="admin-content">
            <ul className="stored-materials catalog-assignment-list">
              {rules.map((assignment) => {
                const { category, subcategory, product } = assignmentTarget(assignment, sections);
                if (!category) return null;
                const target = subcategory ?? category;
                return (
                  <li key={assignmentKey(assignment)}>
                    <div>
                      <a className="repository-link" href={`/${target.slug}`}>
                        {subcategory ? `${category.label} / ${subcategory.label}` : category.label}
                      </a>
                      {product && <small>{product.reference}</small>}
                    </div>
                    <div>
                      {product ? (
                        <a className="repository-link" href={`/${target.slug}#ficha-${encodeURIComponent(product.reference)}`}>
                          {product.name}
                        </a>
                      ) : subcategory ? "Categoría secundaria completa" : "Categoría principal completa"}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
      <h2 className="repository-inventory-heading">Materiales registrados</h2>
      {loading ? <p role="status">Cargando materiales…</p> : error ? <p role="alert">{error}</p> :
        groups.size === 0 ? <p>No hay materiales asignados a este repositorio.</p> :
          Array.from(groups, ([key, category]) => (
            <section className="panel repository-panel" key={key}>
              <div className="panel-heading">
                <h2>{category.slug ? <a className="repository-link" href={`/${category.slug}`}>{category.label}</a> : category.label}</h2>
              </div>
              <div className="admin-content">
                {Array.from(category.groups, ([groupKey, group]) => (
                  <section className="repository-group" key={groupKey}>
                    <h3>{group.slug ? <a className="repository-link" href={`/${group.slug}`}>{group.label}</a> : group.label}</h3>
                    <MaterialList materials={group.materials} />
                  </section>
                ))}
              </div>
            </section>
          ))}
    </>
  );
}
