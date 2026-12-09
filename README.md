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

El contenido del repositorio se monta en `/app` como solo lectura. Los datos
recibidos por la API se guardan en el volumen persistente `materials-data`.

### Desarrollo local

Con [Task](https://taskfile.dev/) instalado, puedes construir la imagen y
ejecutar el portal con Docker Compose:

```sh
task build
task run
```

`task build` construye la imagen; `task run` la construye y arranca el servicio.
El portal escucha en `http://localhost:8080`.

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