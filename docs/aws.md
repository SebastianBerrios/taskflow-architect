# Despliegue en AWS

El código está en [`infra/terraform`](../infra/terraform). No se ha desplegado en una cuenta real: se valida con `terraform validate` y `terraform test` (proveedor simulado).

## Arquitectura

```mermaid
flowchart TB
    user([Navegador]) -->|HTTPS| cf[CloudFront]
    cf -->|"/ (estático)"| s3[(S3 privado)]

    subgraph vpc [VPC]
        subgraph private [Subredes privadas, 2 zonas]
            alb[ALB interno]
            api["API<br/>ECS Fargate, 2 a 6 tareas"]
            worker["Worker<br/>ECS Fargate, 1 tarea"]
            rds[("RDS PostgreSQL<br/>taskflow / analytics")]
            mq{{"Amazon MQ<br/>RabbitMQ 4.2"}}
        end
        nat[NAT Gateway]
    end

    cf -->|"/api/* por VPC origin"| alb --> api
    api -->|"HTTP, DNS privado"| worker
    api --> rds
    worker --> rds
    api -->|AMQPS| mq -->|AMQPS| worker
    api -.-> nat
    worker -.-> nat
    nat -.-> svc["ECR · Secrets Manager · CloudWatch"]
    cw[Alarmas de CloudWatch] --> sns[SNS / correo]
```

## Correspondencia con el entorno local

| Local (Docker Compose) | AWS | Cambia el código |
|---|---|---|
| Nginx | CloudFront + S3 + ALB | No |
| Contenedores `api` y `worker` | ECS Fargate | No |
| `postgres` | RDS PostgreSQL 17 | No, solo `DB_SSL_CA_PATH` |
| `rabbitmq` | Amazon MQ para RabbitMQ | No, solo `RABBITMQ_PROTOCOL=amqps` |
| Archivos generados por `secrets-init` | Secrets Manager | No: se lee `X` en vez de `X_FILE` |
| Logs por `docker compose logs` | CloudWatch Logs | No: ya son JSON por salida estándar |

## Seguridad

- Nada de lo que ejecuta o guarda datos tiene IP pública. La única entrada es CloudFront.
- Cada grupo de seguridad solo admite al componente que lo necesita (`security.tf`).
- **IAM con mínimo privilegio** (`iam.tf`): cada tarea tiene un rol de ejecución que solo descarga su imagen, escribe en su grupo de logs y lee sus secretos. No hay rol de tarea porque la aplicación no llama a ninguna API de AWS.
- El despliegue desde GitHub Actions usa OIDC y solo desde `main`: no hay claves de acceso permanentes.
- Cifrado en reposo en RDS y S3; TLS hacia RDS (verificando el certificado) y hacia Amazon MQ.
- El estado de Terraform contiene las contraseñas generadas, así que debe ir en un bucket S3 cifrado y privado (`versions.tf`).

## Observabilidad

Alarmas en `monitoring.tf`: **mensajes en la cola de fallidos**, errores 5xx, tareas no saludables, CPU y espacio de RDS. Los logs se conservan 30 días y el clúster tiene Container Insights.

## Pasos para desplegar

Requisitos: AWS CLI, Terraform 1.10 o superior, Docker y Node 24.

```bash
cd infra/terraform
terraform init
# 1. Crear primero los registros, para poder subir las imágenes
terraform apply -target=aws_ecr_repository.this

# 2. Construir y subir las imágenes
TAG=$(git rev-parse --short HEAD)
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGISTRY=$ACCOUNT.dkr.ecr.us-east-1.amazonaws.com
aws ecr get-login-password | docker login -u AWS --password-stdin $REGISTRY
for app in api worker; do
  docker build --platform linux/amd64 --target runtime -t $REGISTRY/taskflow/$app:$TAG ../../apps/$app
  docker push $REGISTRY/taskflow/$app:$TAG
done

# 3. Crear el resto
terraform apply -var image_tag=$TAG

# 4. Crear bases y roles (una sola vez), y aplicar migraciones (en cada versión)
CLUSTER=$(terraform output -raw cluster)
NET=$(terraform output -json one_off_task_network | jq -c '{awsvpcConfiguration:{subnets:.subnets,securityGroups:.security_groups}}')
WNET=$(terraform output -json worker_task_network | jq -c '{awsvpcConfiguration:{subnets:.subnets,securityGroups:.security_groups}}')
run() { aws ecs run-task --cluster $CLUSTER --launch-type FARGATE "$@"; }

run --task-definition taskflow-db-bootstrap --network-configuration "$NET"
run --task-definition taskflow-api --network-configuration "$NET" \
  --overrides '{"containerOverrides":[{"name":"api","command":["node","dist/migrate.js"]}]}'
run --task-definition taskflow-worker --network-configuration "$WNET" \
  --overrides '{"containerOverrides":[{"name":"worker","command":["alembic","upgrade","head"]}]}'

# 5. Publicar el frontend
(cd ../../apps/web && npm ci && npm run build)
aws s3 sync ../../apps/web/dist s3://$(terraform output -raw web_bucket) --delete
aws cloudfront create-invalidation --distribution-id $(terraform output -raw distribution_id) --paths '/*'
```

Hasta que terminen el paso 4, la API no está lista y el balanceador la reporta como no saludable.

## Costo estimado

Región `us-east-1`, 730 horas al mes, tráfico bajo. Precios de la [lista pública de precios de AWS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/index.json), consultada el 28/12/2026; el NAT Gateway, de fuentes externas.

| Recurso | Precio unitario | USD / mes |
|---|---|---|
| Amazon MQ `mq.m7g.medium`, un nodo | 0,1367 /h | 100 |
| NAT Gateway | 0,045 /h más datos | 33 |
| Fargate: 3 tareas de 0,25 vCPU y 0,5 GB | 0,04048 vCPU/h y 0,004445 GB/h | 27 |
| Application Load Balancer | 0,0225 /h más LCU | 17 |
| RDS `db.t4g.micro`, 20 GB gp3 | 0,016 /h y 0,115 GB | 14 |
| Secrets Manager: 6 secretos | 0,40 por secreto | 2 |
| CloudWatch, S3, CloudFront, almacenamiento del broker | según uso | 5 a 25 |
| **Total aproximado** | | **200 a 220** |

El broker es la mitad de la factura porque RabbitMQ 4 en Amazon MQ exige la familia `m7g`.

## Alternativas consideradas

| Decisión | Alternativa | Cuándo la elegiría |
|---|---|---|
| Amazon MQ | **SNS + SQS**: casi sin costo a este volumen y sin servidor que dimensionar. Exige escribir otro adaptador de publicación y de consumo. | Si el costo pesa más que tener el mismo broker en local y en producción |
| ECS Fargate | EC2 con Docker Compose (`ops/setup.sh` ya lo prepara) | Para una demo barata, aceptando un solo punto de fallo |
| RDS | Aurora Serverless v2 | Con carga muy variable |
| Un NAT Gateway | Uno por zona, o VPC endpoints | Con un objetivo de disponibilidad |

## Qué falta para producción real

Dominio propio con ACM y Route 53, HTTPS entre CloudFront y el ALB, WAF, `multi_az = true`, broker en clúster de 3 nodos, pipeline de despliegue y rotación de los secretos de la aplicación.
