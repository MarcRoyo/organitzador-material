import { useEffect, useState } from "react";
import type { CatalogSection } from "./catalog";

export type Material = {
  id: string;
  name: string;
  category: string;
  catalog_section?: string;
  reference?: string;
  quantity: number;
  unit?: string;
  location?: string;
  notes?: string;
  created_at: string;
};

export type Repository = {
  reference: string;
  description: string;
};

export function repositoryFor(location: string | undefined, repositories: Repository[]) {
  const reference = location?.trim().toUpperCase();
  return repositories.find((repository) => repository.reference === reference);
}

export function materialClassification(material: Material, sections: CatalogSection[]) {
  const section = sections.find(({ slug }) => slug === material.catalog_section);
  if (section) {
    return {
      category: section.parent ? sections.find(({ slug }) => slug === section.parent) : section,
      subcategory: section.parent ? section : undefined,
    };
  }
  return { category: sections.find(({ label, parent }) => !parent && label === material.category), subcategory: undefined };
}

export function useMaterials() {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function reload() {
    setLoading(true);
    try {
      const response = await fetch("/api/materials");
      if (!response.ok) throw new Error();
      const records = await response.json() as Material[];
      setMaterials(Array.isArray(records) ? records : []);
      setError("");
    } catch {
      setError("No se pudo cargar el inventario.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void reload(); }, []);
  return { materials, loading, error, reload };
}

export function MaterialLocation({ location, repositories }: { location?: string; repositories: Repository[] }) {
  const repository = repositoryFor(location, repositories);
  return repository
    ? <a className="repository-link" href={`/repositorios/${repository.reference}`}>{repository.reference}</a>
    : <>{location || "Sin asignar"}</>;
}

export function MaterialList({ materials, repositories }: { materials: Material[]; repositories?: Repository[] }) {
  return (
    <ul className="stored-materials">
      {materials.map((material) => (
        <li key={material.id}>
          <div>
            <strong>{material.name}</strong>
            {material.reference && <small>Referencia <code>{material.reference}</code></small>}
            {material.notes && <small>{material.notes}</small>}
          </div>
          <div>
            <span>{material.quantity} {material.unit || "uds."}</span>
            {repositories && <small><MaterialLocation location={material.location} repositories={repositories} /></small>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CatalogMaterials({ section, sections, repositories }: {
  section: CatalogSection;
  sections: CatalogSection[];
  repositories: Repository[];
}) {
  const { materials, loading, error } = useMaterials();
  const matches = materials.filter((material) => {
    const { category, subcategory } = materialClassification(material, sections);
    return section.slug === (section.parent ? subcategory?.slug : category?.slug);
  });
  return (
    <section className="panel repository-panel">
      <div className="panel-heading"><h2>Material en el inventario</h2></div>
      <div className="admin-content">
        {loading ? <p role="status">Cargando materiales…</p> : error ? <p role="alert">{error}</p> :
          matches.length ? <MaterialList materials={matches} repositories={repositories} /> : <p>Aún no hay materiales registrados en esta sección.</p>}
      </div>
    </section>
  );
}
