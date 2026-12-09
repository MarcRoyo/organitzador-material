import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { CatalogSection } from "./catalog";
import type { Repository } from "./inventory";

export type RepositoryAssignment = {
  repository: string;
  category: string;
  subcategory: string;
  tertiary: string;
};

export function assignmentKey(assignment: RepositoryAssignment) {
  return JSON.stringify([assignment.repository, assignment.category, assignment.subcategory, assignment.tertiary]);
}

export function assignmentTarget(assignment: RepositoryAssignment, sections: CatalogSection[]) {
  const category = sections.find(({ slug, parent }) => slug === assignment.category && !parent);
  const subcategory = sections.find(({ slug, parent }) => slug === assignment.subcategory && parent === category?.slug);
  const product = subcategory?.products?.find(({ reference }) => reference === assignment.tertiary);
  const available = Boolean(category && (!assignment.subcategory || subcategory) && (!assignment.tertiary || product));
  return { category, subcategory, product, available };
}

export function RepositoryLinks({ assignments, category, subcategory, tertiary }: {
  assignments: RepositoryAssignment[];
  category: string;
  subcategory?: string;
  tertiary?: string;
}) {
  const references = [...new Set(assignments.filter((assignment) =>
    assignment.category === category &&
    (!subcategory || !assignment.subcategory || assignment.subcategory === subcategory) &&
    (!tertiary || !assignment.tertiary || assignment.tertiary === tertiary),
  ).map(({ repository }) => repository))].sort();
  if (!references.length) return null;
  return (
    <div className="assigned-repositories">
      <span>{references.length === 1 ? "Repositorio" : "Repositorios"}</span>
      {references.map((reference) => <a className="repository-link" href={`/repositorios/${reference}`} key={reference}>{reference}</a>)}
    </div>
  );
}

export function AssignmentAdmin({ assignments, sections, repositories, loading, error, reload }: {
  assignments: RepositoryAssignment[];
  sections: CatalogSection[];
  repositories: Repository[];
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
}) {
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("");
  const children = sections.filter(({ parent }) => parent === category);
  const products = children.find(({ slug }) => slug === subcategory)?.products ?? [];

  async function change(method: "POST" | "DELETE", assignment: RepositoryAssignment) {
    setBusy(true);
    setErrorMessage("");
    setMessage("");
    try {
      const response = await fetch("/api/repository-assignments", {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(assignment),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error ?? "No se pudo guardar la asignación.");
      }
      await reload();
      setMessage(method === "POST" ? "Asignación guardada." : "Asignación eliminada.");
    } catch (reason) {
      setErrorMessage(reason instanceof Error ? reason.message : "No se pudo guardar la asignación.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void change("POST", {
      repository: String(fields.get("repository") ?? ""), category, subcategory, tertiary: String(fields.get("tertiary") ?? ""),
    });
  }

  return (
    <section className="panel admin-panel">
      <div className="panel-heading"><h2>Asignaciones de repositorios al catálogo</h2></div>
      <div className="admin-content">
        {error && <p className="error-banner" role="alert">{error}</p>}
        {errorMessage && <p className="error-banner" role="alert">{errorMessage}</p>}
        {message && <p role="status">{message}</p>}
        <form className="material-form" onSubmit={submit}>
          <label className="form-field"><span>Repositorio</span><select name="repository" required defaultValue="">
            <option value="">Elige una caja</option>
            {repositories.map(({ reference }) => <option key={reference}>{reference}</option>)}
          </select></label>
          <label className="form-field"><span>Categoría principal</span>
            <select required value={category} onChange={(event) => { setCategory(event.target.value); setSubcategory(""); }}>
              <option value="">Elige una categoría</option>
              {sections.filter(({ parent }) => !parent).map(({ slug, label }) => <option key={slug} value={slug}>{label}</option>)}
            </select>
          </label>
          <label className="form-field"><span>Categoría secundaria</span>
            <select value={subcategory} disabled={!children.length} onChange={(event) => setSubcategory(event.target.value)}>
              <option value="">Toda la categoría principal</option>
              {children.map(({ slug, label }) => <option key={slug} value={slug}>{label}</option>)}
            </select>
          </label>
          <label className="form-field"><span>Categoría terciaria</span>
            <select name="tertiary" key={subcategory} disabled={!products.length} defaultValue="">
              <option value="">Toda la categoría secundaria</option>
              {products.map(({ reference, name }) => <option key={reference} value={reference}>{name} · {reference}</option>)}
            </select>
          </label>
          <div className="form-actions"><button className="primary-button" disabled={busy || loading || Boolean(error)} type="submit"><Plus size={17} /> Añadir asignación</button></div>
        </form>
        <label className="form-field assignment-filter"><span>Filtrar por repositorio</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">Todos los repositorios</option>
            {repositories.map(({ reference }) => <option key={reference}>{reference}</option>)}
          </select>
        </label>
        {loading && <p role="status">Cargando asignaciones…</p>}
        <ul className="admin-sections">
          {assignments.filter(({ repository }) => !filter || repository === filter).map((assignment) => {
            const { category: root, subcategory: child, product } = assignmentTarget(assignment, sections);
            const path = [root?.label ?? assignment.category, child?.label ?? assignment.subcategory, product?.reference ?? assignment.tertiary].filter(Boolean).join(" / ");
            return (
              <li className="admin-row" key={assignmentKey(assignment)}>
                <span><strong>{assignment.repository}</strong> · {path}</span>
                <button className="text-button" type="button" disabled={busy} aria-label={`Eliminar asignación ${assignment.repository} ${path}`}
                  onClick={() => { if (window.confirm(`¿Eliminar la asignación de ${assignment.repository} a «${path}»?`)) void change("DELETE", assignment); }}>
                  <Trash2 size={15} /> Eliminar
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
