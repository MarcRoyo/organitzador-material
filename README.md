# organitzador-material

## Portal web

El portal está construido con React y Vite. Docker instala las dependencias de
Node y compila el frontend durante el build de la imagen; no necesitas instalar
Node ni ejecutar `npm install` en el host. Compose monta templates e imágenes
del repositorio como contenido de solo lectura. `config.yml` usa
`web_content_path: "."`, por lo que no hace falta declarar `WEB_CONTENT_PATH`.

Construye la imagen e inicia el servicio con:

```sh
docker compose up --build
```

La web queda disponible en `http://localhost:8080`. Para detener el servicio:

```sh
docker compose down
```

Compose monta los archivos de contenido en `/content` en modo de solo lectura.
`config.yml` define `delta_data_path: "/data"`. Docker monta la carpeta local
`./data` en esa ruta. Las tablas Delta quedan visibles en `data/`, que Git ignora.
El proceso usa UID y GID `1000:1000` por defecto. Si tu usuario tiene otros
valores, exporta `DATA_UID=$(id -u)` y `DATA_GID=$(id -g)` antes de iniciar
Compose para que el proceso pueda escribir en esa carpeta. Para ejecutar el backend
fuera del contenedor, puedes indicar una ruta local absoluta o relativa a `config.yml`.

Al crear las tablas de inventario y catálogo, el backend importa
`materials.json` y `catalog.json` si existen en ese directorio y conserva los
originales. Las variables `MATERIALS_DATA_PATH` y `CATALOG_DATA_PATH` siguen
permitiendo indicar una tabla directamente o un origen de migración `.json`.
Si usas `MATERIALS_DATA_PATH`, su directorio también se usa para los
repositorios y sus asignaciones.

La web carga el catálogo mediante `GET /api/catalog` y los cambios de Admin
se guardan en la tabla Delta `catalog.delta`. El archivo `seeds/catalog.json`
se incorpora al backend y solo proporciona el catálogo inicial cuando todavía
no hay una tabla Delta ni un JSON anterior que importar.

### Desarrollo local

Con [Task](https://taskfile.dev/) instalado, puedes construir la imagen y
ejecutar el portal con Docker Compose:

```sh
task build
task run
```

`task build` construye la imagen. `task run` construye y arranca el servicio en
segundo plano, muestra la dirección local y la IP de red si está disponible,
y devuelve el control a la terminal. Ejecuta `task logs` para seguir los logs.

### Administración del catálogo

En `/admin` puedes crear, editar y eliminar secciones, organizar subcategorías
y gestionar sus fichas. Para la imagen de una ficha, indica el nombre del archivo
en `static/img`. Para borrar una categoría principal, elimina primero sus
subcategorías. También puedes registrar material del inventario desde Admin.

### Repositorios

En **Repositorios** (`/repositorios`) puedes abrir las cajas de RP0001 a RP0009
y consultar tanto las asignaciones del catálogo como el inventario registrado.
Desde el catálogo puedes abrir las cajas asignadas a una categoría o ficha.

En **Admin** puedes añadir o quitar asignaciones de catálogo a tres niveles:

- **Principal.** Si solo eliges una categoría principal, se aplica a todas sus subcategorías y fichas.
- **Secundaria.** Si eliges una subcategoría, se aplica a sus fichas.
- **Terciaria.** Si eliges una ficha, se aplica solo a esa referencia dentro de su subcategoría.

Pueden coincidir asignaciones de varios niveles y repositorios. El portal
muestra una sola vez cada caja aplicable. La carga inicial incluye las 52
asignaciones proporcionadas para RP0001 a RP0004. Se escribe solo al crear la
tabla, de modo que un reinicio conserva las altas y bajas hechas en Admin.
Si se retira una categoría o ficha del catálogo, el portal deja de mostrar sus
asignaciones en las vistas públicas. Admin permite eliminarlas por separado.

Asignar una categoría a una caja no crea existencias. La ubicación física de
cada registro de inventario se gestiona por separado en Admin. Una ubicación
existente que coincide con el código de una caja se reconoce automáticamente.
Las demás ubicaciones se conservan como texto.

### Modelo de datos en Delta Lake

Cada tabla tiene archivos Parquet y un registro de transacciones versionado
en `_delta_log`. El backend publica una nueva versión de la tabla al escribir.
La configuración actual utiliza una sola instancia escritora.

| Tabla | Una fila representa | Campos y relaciones | API |
| --- | --- | --- | --- |
| `catalog.delta` | Una categoría principal o secundaria | `slug` es un alias único, `label` es el nombre y `parent` es el alias de la principal, o vacío para una principal. `products` contiene las fichas terciarias con `reference`, `name` e `image`. La referencia es única dentro de su secundaria. | `/api/catalog` |
| `repositories.delta` | Una caja física | `reference` es el código de caja, por ejemplo `RP0003`, y `description` identifica la caja. | `/api/repositories` |
| `repository_assignments.delta` | Una asignación de una caja a un nivel del catálogo | La combinación `repository`, `category`, `subcategory` y `tertiary` identifica la asignación. Los alias se enlazan con `catalog.slug` y `products.reference`. Los niveles inferiores sin asignar se guardan como cadenas vacías. | `/api/repository-assignments` |
| `materials.delta` | Un registro de inventario con existencias | `id`, `name`, `category`, `catalog_section` opcional (alias principal o secundario), `reference`, `quantity` (entero), `unit`, `location`, `notes` y `created_at` (texto RFC 3339). `location` puede contener un código de repositorio o una ubicación libre. | `/api/materials` |

### API de materiales

`GET /api/materials` devuelve los registros guardados. Para añadir un material,
envía un JSON a `POST /api/materials`:

```sh
curl -X POST http://localhost:8080/api/materials \
  -H 'Content-Type: application/json' \
  -d '{"name":"Válvula de paso","category":"Fontanería","quantity":3,"unit":"unidades"}'
```

Cada registro admite `name`, `category`, `reference`, `quantity`, `unit`,
`location` y `notes`.
