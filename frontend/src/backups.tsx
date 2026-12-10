import { useState } from "react";

export function BackupAdmin() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function run(restore: boolean) {
    if (restore && !window.confirm("¿Restaurar la copia JSON? Esta operación reemplazará todos los datos actuales de las cuatro tablas Delta.")) return;
    if (!restore && !window.confirm("¿Guardar la copia JSON? Si ya existe una copia, se reemplazará.")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(restore ? "/api/backups/restore" : "/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "No se pudo completar la operación.");
      }
      setMessage(restore ? "Se han restaurado las cuatro tablas Delta." : "Copia guardada en backups/delta-backup.json.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel admin-panel">
      <div className="admin-content">
        <p>La copia en <code>backups/delta-backup.json</code> incluye materiales, catálogo, repositorios y asignaciones.</p>
        <p>Al restaurar la copia se reemplazan todos los datos actuales de esas tablas.</p>
        <div className="form-actions">
          <button className="primary-button" type="button" disabled={busy} onClick={() => void run(false)}>Guardar copia JSON</button>
          <button className="cancel-button" type="button" disabled={busy} onClick={() => void run(true)}>Restaurar desde JSON</button>
        </div>
        {busy && <p role="status">Procesando…</p>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
