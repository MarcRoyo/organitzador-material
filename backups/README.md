# Copia de seguridad

En **Admin → Copias de seguridad**, «Guardar copia JSON» escribe o sustituye
`backups/delta-backup.json` con los datos actuales del inventario, el catálogo,
los repositorios y sus asignaciones. El archivo está disponible para añadirlo
a Git manualmente. Docker Compose monta esta carpeta para conservarlo en el host.

«Restaurar desde JSON» lee ese mismo archivo y, tras confirmar la operación,
reemplaza el contenido de las cuatro tablas Delta. La copia incluye las
referencias a imágenes del catálogo. Las imágenes se guardan en `static/img`.
