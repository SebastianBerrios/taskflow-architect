# API and worker on Fargate: containers without servers to patch.

resource "aws_ecr_repository" "this" {
  for_each = toset(["api", "worker"])

  name                 = "${var.name}/${each.key}"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "this" {
  for_each = aws_ecr_repository.this

  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the last 20 images"
      selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 20 }
      action       = { type = "expire" }
    }]
  })
}

resource "aws_ecs_cluster" "this" {
  name = var.name

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_cloudwatch_log_group" "this" {
  for_each = toset(["api", "worker", "db-bootstrap"])

  name              = "/ecs/${var.name}/${each.key}"
  retention_in_days = 30
}

# Private DNS so the API finds the worker at worker.<name>.internal.
resource "aws_service_discovery_private_dns_namespace" "this" {
  name = "${var.name}.internal"
  vpc  = aws_vpc.this.id
}

resource "aws_service_discovery_service" "worker" {
  name = "worker"

  dns_config {
    namespace_id = aws_service_discovery_private_dns_namespace.this.id

    dns_records {
      type = "A"
      ttl  = 10
    }
  }
}

locals {
  broker_host = regex("^amqps://([^:/]+)", aws_mq_broker.this.instances[0].endpoints[0])[0]

  database_environment = {
    DB_HOST        = aws_db_instance.this.address
    DB_PORT        = tostring(aws_db_instance.this.port)
    DB_SSL_CA_PATH = "/etc/ssl/certs/rds-global-bundle.pem"
  }

  broker_environment = {
    RABBITMQ_PROTOCOL = "amqps"
    RABBITMQ_HOST     = local.broker_host
    RABBITMQ_PORT     = "5671"
    RABBITMQ_USER     = "taskflow"
  }

  api_environment = merge(local.database_environment, local.broker_environment, {
    DB_NAME    = "taskflow"
    DB_USER    = "taskflow_api"
    PORT       = "3000"
    WORKER_URL = "http://worker.${var.name}.internal:8000"
    # CloudFront and the load balancer both append to X-Forwarded-For.
    TRUST_PROXY_HOPS = "2"
  })

  worker_environment = merge(local.database_environment, local.broker_environment, {
    DB_NAME = "analytics"
    DB_USER = "taskflow_worker"
  })

  # Environment variable -> secret, per service. It also drives the IAM
  # policies, so a service can read exactly what it is given.
  service_secrets = {
    api = {
      DB_PASSWORD       = aws_secretsmanager_secret.this["api-db-password"].arn
      RABBITMQ_PASSWORD = aws_secretsmanager_secret.this["rabbitmq-password"].arn
      JWT_SECRET        = aws_secretsmanager_secret.this["jwt-secret"].arn
      INTERNAL_TOKEN    = aws_secretsmanager_secret.this["internal-token"].arn
    }
    worker = {
      DB_PASSWORD       = aws_secretsmanager_secret.this["worker-db-password"].arn
      RABBITMQ_PASSWORD = aws_secretsmanager_secret.this["rabbitmq-password"].arn
      INTERNAL_TOKEN    = aws_secretsmanager_secret.this["internal-token"].arn
    }
    db-bootstrap = {
      # "<arn>:password::" picks one key of the JSON secret that RDS manages.
      PGPASSWORD         = "${aws_db_instance.this.master_user_secret[0].secret_arn}:password::"
      API_DB_PASSWORD    = aws_secretsmanager_secret.this["api-db-password"].arn
      WORKER_DB_PASSWORD = aws_secretsmanager_secret.this["worker-db-password"].arn
    }
  }

  containers = {
    api = {
      image       = "${aws_ecr_repository.this["api"].repository_url}:${var.image_tag}"
      environment = local.api_environment
      port        = 3000
      command     = null
      healthCheck = ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/api/health/live"]
    }
    worker = {
      image       = "${aws_ecr_repository.this["worker"].repository_url}:${var.image_tag}"
      environment = local.worker_environment
      port        = 8000
      command     = null
      healthCheck = [
        "CMD", "python", "-c",
        "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/health', timeout=2)",
      ]
    }
    # One-off task that creates the two databases and roles, running the same
    # script that bootstraps the local Postgres container.
    db-bootstrap = {
      image = "public.ecr.aws/docker/library/postgres:17-alpine"
      environment = {
        PGHOST     = aws_db_instance.this.address
        PGUSER     = aws_db_instance.this.username
        PGDATABASE = "postgres"
        PGSSLMODE  = "require"
      }
      port        = null
      command     = ["sh", "-c", file("${path.module}/../docker/postgres/init.sh")]
      healthCheck = null
    }
  }
}

resource "aws_ecs_task_definition" "this" {
  for_each = local.containers

  family                   = "${var.name}-${each.key}"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution[each.key].arn
  # No task_role_arn: the applications call no AWS API, so they get no permission.

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([{
    name      = each.key
    image     = each.value.image
    essential = true
    command   = each.value.command

    environment = [for name, value in each.value.environment : { name = name, value = value }]
    secrets     = [for name, arn in local.service_secrets[each.key] : { name = name, valueFrom = arn }]

    portMappings = each.value.port == null ? [] : [{ containerPort = each.value.port }]

    healthCheck = each.value.healthCheck == null ? null : {
      command     = each.value.healthCheck
      interval    = 30
      timeout     = 5
      retries     = 3
      startPeriod = 30
    }

    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.this[each.key].name
        awslogs-region        = var.region
        awslogs-stream-prefix = each.key
      }
    }
  }])
}

resource "aws_ecs_service" "api" {
  name            = "api"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.this["api"].arn
  desired_count   = var.api_desired_count
  launch_type     = "FARGATE"

  health_check_grace_period_seconds = 30

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.this["api"].id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 3000
  }

  # A release that does not become healthy is rolled back on its own.
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  # Autoscaling owns the count after the first deploy.
  lifecycle {
    ignore_changes = [desired_count]
  }

  depends_on = [aws_lb_listener.http]
}

resource "aws_ecs_service" "worker" {
  name            = "worker"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.this["worker"].arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.this["worker"].id]
    assign_public_ip = false
  }

  service_registries {
    registry_arn = aws_service_discovery_service.worker.arn
  }

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }
}

resource "aws_appautoscaling_target" "api" {
  service_namespace  = "ecs"
  resource_id        = "service/${aws_ecs_cluster.this.name}/${aws_ecs_service.api.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  min_capacity       = var.api_desired_count
  max_capacity       = var.api_desired_count * 3
}

resource "aws_appautoscaling_policy" "api_cpu" {
  name               = "${var.name}-api-cpu"
  policy_type        = "TargetTrackingScaling"
  service_namespace  = aws_appautoscaling_target.api.service_namespace
  resource_id        = aws_appautoscaling_target.api.resource_id
  scalable_dimension = aws_appautoscaling_target.api.scalable_dimension

  target_tracking_scaling_policy_configuration {
    target_value = 60

    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
  }
}
