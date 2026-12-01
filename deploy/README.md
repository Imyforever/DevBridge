# Despliegue y conexión remota — DevBridge Studios

Esta carpeta documenta cómo exponer de forma segura las dos bases de datos para pruebas y conexión remota desde otros equipos del equipo o del profesor.

## 1. PostgreSQL remoto (Neon)

1. Crea dos proyectos o ramas en [Neon](https://neon.tech):
   - **Principal (`PG_URL` / `PG_ADMIN_URL` / `PG_BACKUP_URL`)**: usada por la API y los scripts.
   - **Réplica de respaldo (`PG_REPLICA_URL`)**: destino remoto donde `npm run backup` restaura automáticamente cada `.dump`.
2. Todas las conexiones a Neon utilizan TLS (`sslmode=require`).
3. Ejecuta `npm run db:setup` para crear el esquema `devbridge`, roles (`devbridge_owner`, `devbridge_app`, `devbridge_analista`, `devbridge_respaldo`), permisos por columna y políticas RLS.
4. En `backend/.env`, configura `PG_URL` exclusivamente con el rol `devbridge_app` (sin DDL y con tablas append-only protegidas).

## 2. Neo4j 5 Enterprise remoto (Docker + túnel seguro o TLS)

Arranca el contenedor desde la raíz del proyecto:

```bash
docker compose --env-file backend/.env up -d
```

### Opción A — Túnel seguro (Tailscale / Cloudflare Tunnel / SSH) — Recomendada

- **Tailscale**: instala Tailscale en el host de Docker y en los clientes; usa `NEO4J_URI=bolt://<IP-tailscale>:7687`.
- **Túnel SSH**: desde el equipo remoto ejecuta:
  ```bash
  ssh -L 7687:127.0.0.1:7687 usuario@servidor-docker
  ```
  y apunta `NEO4J_URI=bolt://127.0.0.1:7687`.

### Opción B — TLS directo sobre Bolt (`bolt+s://`)

1. Genera o coloca el certificado y llave privada en `deploy/certs/bolt/public.crt` y `deploy/certs/bolt/private.key` (nunca subas llaves privadas al repositorio).
2. Descomenta el bloque TLS en `docker-compose.yml` y el volumen `./deploy/certs:/ssl:ro`.
3. Reinicia el contenedor y conecta con `NEO4J_URI=bolt+s://<tu-dominio>:7687` (o `bolt+ssc://` si el certificado es autofirmado).
