FROM node:22-alpine AS frontend

WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY frontend ./frontend
COPY vite.config.ts tsconfig.json ./
RUN npm run build

FROM golang:1.23-alpine AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/organitzador-material .

FROM alpine:3.21

RUN addgroup -S app && adduser -S -G app app \
    && mkdir -p /data /content/templates /content/static/css /content/static/img /content/static/js \
    && chown app:app /data
WORKDIR /content
COPY --from=builder /out/organitzador-material /usr/local/bin/organitzador-material
COPY --from=frontend /src/static/portal /content/static/portal
COPY config.yml /content/config.yml

ENV GIN_MODE=release
EXPOSE 8080
USER app
ENTRYPOINT ["/usr/local/bin/organitzador-material"]