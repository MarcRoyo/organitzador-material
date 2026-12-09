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

export function Repositories({ repositories, repository, sections, assignments }: {
  repositories: Repository[];
  repository?: Repository;
  sections: CatalogSection[];
  assignments: RepositoryAssignment[];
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
        {error && <p role="alert">{error}</p>}
        <div className="catalog-grid">
          {repositories.map(({ reference, description }) => {
            const count = contents.get(reference)?.length ?? 0;
            const assignmentCount = assignments.filter((assignment) => assignment.repository === reference).length;
            return (
              <a className="catalog-tile repository-tile" href={`/repositorios/${reference}`} key={reference}>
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
