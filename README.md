# TaskFlow

Gestión de tareas con tres servicios: una API en NestJS, un worker en Python y un frontend en React, comunicados por HTTP y RabbitMQ.

## Cómo levantarlo

Solo hace falta Docker con Compose 2.20 o superior.

```bash
docker compose up --build
```

| Qué | Dónde |
|---|---|
| Aplicación | http://localhost:8080 |
| Documentación de la API (Swagger) | http://localhost:8080/api/docs |

Crea una cuenta desde la propia pantalla (contraseña de 8 caracteres o más). No hay que configurar nada: las contraseñas y claves se generan al primer arranque. Si el puerto 8080 está ocupado, copia `.env.example` a `.env` y cambia `WEB_PORT`.

`docker compose down` detiene todo y conserva los datos; `docker compose down -v` los borra.

## Arquitectura

```mermaid
flowchart LR
    browser([Navegador]) -->|:8080| nginx

    subgraph compose [Docker Compose]
        nginx["Nginx<br/>estáticos + proxy"]
        api["API NestJS"]
        worker["Worker Python"]
        mq{{RabbitMQ}}
        db1[("PostgreSQL<br/>base taskflow")]
        db2[("PostgreSQL<br/>base analytics")]
    end

    nginx -->|/api| api
    api --> db1
    api -->|eventos| mq --> worker
    api -->|"reporte (HTTP interno)"| worker
    worker --> db2
```

- **Eventos por cola.** Crear o completar una tarea no espera a la analítica ni falla si está caída.
- **Reporte por HTTP interno.** La persona está esperando la respuesta. Si el worker no contesta, la API responde 503 y el resto sigue funcionando.
- **Una base y un usuario por servicio**, en la misma instancia de PostgreSQL. Ninguno puede leer los datos del otro.
- **Una sola puerta de entrada.** Solo Nginx publica un puerto; las bases y el broker están en una red sin salida.

### Qué pasa al completar una tarea

```mermaid
sequenceDiagram
    participant C as Cliente
    participant A as API
    participant D as Base taskflow
    participant Q as RabbitMQ
    participant W as Worker

    C->>A: PATCH /api/tasks/:id/status
    rect rgba(128, 128, 128, 0.12)
        note over A,D: una transacción
        A->>D: actualiza la tarea
        A->>D: inserta task.completed en outbox
    end
    A-->>C: 200
    A->>Q: publica el evento pendiente
    Q-->>A: confirmado (se marca como publicado)
    Q->>W: entrega
    W->>W: registra el event_id y actualiza su copia
    W->>Q: ack
```

## Estructura

```
apps/api       API (TypeScript, NestJS)
apps/worker    Worker (Python, FastAPI, aio-pika)
apps/web       Frontend (React, Vite) y configuración de Nginx
contracts      JSON Schema de los eventos, probado en ambos lados
infra/docker   Arranque de PostgreSQL y generación de secretos
infra/terraform  Infraestructura de AWS
ops            Preparación de servidor Linux, systemd y copias de seguridad
scripts        Prueba de extremo a extremo
docs           Despliegue en AWS y decisiones de arquitectura
```

## Por qué esta arquitectura

La API usa **arquitectura hexagonal** (puertos y adaptadores), organizada por funcionalidad:

```
apps/api/src/tasks/
  domain/          la tarea y sus reglas
  application/     un caso de uso por archivo y los puertos que necesita
  infrastructure/  PostgreSQL
  http/            controlador y validación de entrada
```

`domain/` y `application/` no importan NestJS, Kysely ni RabbitMQ, y [una regla de ESLint](apps/api/eslint.config.js) lo impide. Así las reglas de negocio se prueban en milisegundos sin infraestructura, y cambiar de base o de broker no las toca. NestJS queda como lo que conecta las piezas ([`tasks.module.ts`](apps/api/src/tasks/tasks.module.ts)).

El worker sigue la misma idea con menos capas; [`__main__.py`](apps/worker/src/taskflow_worker/__main__.py) es el único módulo que conoce las clases concretas.

Las decisiones con sus alternativas están en [`docs/adr`](docs/adr).

## Patrones de diseño

| Patrón | Problema que resuelve | Dónde verlo |
|---|---|---|
| Inyección de dependencias | Probar casos de uso sin base ni cola | [`tasks.module.ts`](apps/api/src/tasks/tasks.module.ts) |
| Repository | El negocio no conoce SQL | [puerto](apps/api/src/tasks/application/ports/task.repository.ts) y [adaptador](apps/api/src/tasks/infrastructure/kysely-task.repository.ts) |
| Unit of Work + Transactional Outbox | La tarea y su evento se guardan juntos o no se guarda ninguno | [unit of work](apps/api/src/tasks/infrastructure/kysely-task.unit-of-work.ts) y [relay](apps/api/src/shared/infrastructure/outbox/outbox-relay.ts) |
| Factory (`Task.create` / `Task.rehydrate`) | No puede construirse una tarea inválida | [`task.ts`](apps/api/src/tasks/domain/task.ts) |
| Adapter | Aislar RabbitMQ, argon2, JWT y la llamada al worker | [publicador](apps/api/src/shared/infrastructure/messaging/rabbitmq.publisher.ts) |
| Strategy | Un formato de reporte por clase | [`exporters.py`](apps/worker/src/taskflow_worker/infrastructure/exporters.py) |

## SOLID

| Principio | Dónde se aplica |
|---|---|
| **S**, responsabilidad única | Cada caso de uso es una clase; el controlador solo traduce HTTP |
| **O**, abierto/cerrado | Un formato nuevo es una clase más en el registro de exportadores del worker, sin tocar las existentes (la API además lo añade a su lista de formatos aceptados) |
| **L**, sustitución de Liskov | [La misma batería de pruebas](apps/api/test/contracts/task-repository.contract.ts) corre contra el repositorio en memoria y el de PostgreSQL |
| **I**, segregación de interfaces | `TaskReader` y `TaskWriter` separados: los casos de uso de lectura no pueden escribir |
| **D**, inversión de dependencias | Los puertos se declaran en `application/`; la infraestructura los implementa |

## Mensajería y fallos

La entrega es **al menos una vez**, así que el consumidor es idempotente.

| Situación | Qué ocurre |
|---|---|
| RabbitMQ caído | La tarea se guarda; el evento espera en `outbox` y sale al volver |
| Worker caído | Los mensajes esperan en la cola; el reporte responde 503 |
| Evento repetido | `processed_events` lo reconoce y no tiene efecto |
| Evento atrasado | Se ignora si ya hay una versión más nueva de la tarea |
| Fallo temporal al procesar | Cola de reintento con 5 s de espera; 5 intentos |
| Mensaje inválido o intentos agotados | Cola `analytics.tasks.dlq` |

Para reprocesar la cola de fallidos una vez corregida la causa:

```bash
docker compose exec worker python -m taskflow_worker.replay
```

## API

Todas las rutas empiezan por `/api`. Las de tareas y reportes requieren `Authorization: Bearer <token>`.

| Método y ruta | Acción |
|---|---|
| `POST /auth/register`, `POST /auth/login` | Cuenta y token JWT (1 hora) |
| `GET /tasks?status=&page=&pageSize=` | Listar |
| `POST /tasks` | Crear |
| `GET /tasks/:id` | Ver una |
| `PATCH /tasks/:id` | Editar título y descripción |
| `PATCH /tasks/:id/status` | Cambiar estado |
| `DELETE /tasks/:id` | Eliminar |
| `GET /reports/tasks?format=json\|csv` | Reporte: pendientes, en progreso, completadas, avance y tiempo promedio de resolución |
| `GET /health/live`, `GET /health/ready` | Salud |

- Estados: `pending`, `in_progress` y `completed`. Una tarea completada solo puede reabrirse a `pending`.
- Enviar `version` al editar evita pisar un cambio ajeno: si está desfasada, responde 409.
- Los errores usan `application/problem+json` (RFC 9457), sin detalles internos.

El reporte es **consistente con un pequeño retraso**: un cambio recién hecho tarda un instante en reflejarse. La respuesta incluye `lastEventAt`.

## Frontend

- **Primero el móvil.** En pantallas estrechas se ve una columna por estado, elegida con pestañas; a partir de 960 px, un tablero de tres columnas donde las tarjetas se arrastran. Los botones siguen ahí para usarlo con teclado o en táctil.
- **Actualización optimista.** La tarjeta se mueve al instante; si la API rechaza el cambio (edición simultánea, transición inválida, red caída), vuelve a su sitio y se avisa. Ver [`useTasks.ts`](apps/web/src/features/tasks/useTasks.ts).
- **Todos los estados a la vista:** carga con *skeletons*, columnas vacías ilustradas, errores con reintento, sesión expirada y reporte no disponible.
- **Reporte visual** con un anillo y barras, y la descarga en CSV.
- **Tema claro y oscuro** según el sistema, con un botón para cambiarlo. Si el sistema pide reducir el movimiento, se quitan las animaciones.
- **Sin librerías de animación:** CSS, SVG y la API View Transitions del navegador. Las fuentes (Fraunces y Figtree) se sirven desde la propia aplicación, porque la CSP no permite orígenes externos.

## Seguridad

- Ninguna credencial en el repositorio. Un contenedor genera valores aleatorios y entrega a cada servicio solo los suyos.
- Contraseñas con argon2; JWT con algoritmo fijado; límite de intentos en registro y login.
- Cada usuario ve solo sus tareas: el dueño sale del token y una tarea ajena responde 404.
- Validación de entrada con lista blanca de campos.
- Contenedores sin root y cabeceras de seguridad (CSP) en Nginx.

## Pruebas

Todo corre con Docker, en un proyecto aparte que no toca tus datos:

```bash
docker compose -f compose.test.yaml run --rm --build api-test      # unitarias e integración de la API
docker compose -f compose.test.yaml run --rm --build worker-test   # lint, tipos y pruebas del worker
docker compose -f compose.test.yaml run --rm --build web-test      # frontend
./scripts/smoke.sh                                                 # extremo a extremo (en Windows, desde Git Bash)
```

`smoke.sh` levanta un sistema vacío y, además del recorrido normal, **provoca fallos**: apaga RabbitMQ, apaga el worker, reentrega todos los eventos y envía un mensaje corrupto.

La integración continua está en [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Linux

[`ops/setup.sh`](ops/setup.sh) prepara un servidor Ubuntu 24.04: usuario de sistema sin login, permisos, Docker, firewall, servicio de systemd y copia diaria de las bases.

```bash
sudo ./ops/setup.sh --dry-run   # muestra lo que haría
sudo ./ops/setup.sh
```

Es repetible (una segunda ejecución no duplica nada). La creación del usuario y los permisos se probó en un contenedor; el firewall y systemd requieren un servidor real y no se han probado.

El proxy inverso está en [`apps/web/nginx.conf`](apps/web/nginx.conf), y las copias y su restauración en [`ops/backup.sh`](ops/backup.sh).

## AWS

Arquitectura, diagrama, pasos, costos estimados y alternativas en [`docs/aws.md`](docs/aws.md): CloudFront y S3, ECS Fargate, RDS, Amazon MQ, Secrets Manager, CloudWatch e IAM con mínimo privilegio. No se ha desplegado en una cuenta real.

```bash
docker run --rm -v "${PWD}/infra:/infra" -w /infra/terraform -e TF_DATA_DIR=/tmp/tf --entrypoint sh hashicorp/terraform:1.17 -c "terraform init -backend=false -lockfile=readonly && terraform test"
```

## Limitaciones conocidas

- Los dos servicios comparten el usuario de RabbitMQ, con todos los permisos.
- El relay publica dentro de una transacción de base de datos: simple y correcto, pero limita el volumen.
- Las tablas `outbox` y `processed_events` crecen sin limpieza.
- La notificación (simulada en el log) puede perderse si el worker cae justo después de guardar.
- El token vive en `sessionStorage`; no hay refresh token ni cierre de sesión en el servidor.
- El límite de intentos se cuenta en memoria: con varias instancias de la API es por instancia.
- En local no hay HTTPS.

## Con una semana más

1. Refresh tokens en cookie `httpOnly` y revocación.
2. Trazas con OpenTelemetry que sigan una petición hasta el worker, y métricas.
3. Limpieza periódica de `outbox` y `processed_events`.
4. Separar el consumidor del endpoint de reportes para escalarlos por separado.
5. Un adaptador para SNS + SQS y comparar costos con Amazon MQ.
6. Pruebas del frontend en navegador (Playwright) y pruebas de carga.
7. Pipeline de despliegue a AWS con el rol OIDC que ya está definido.
