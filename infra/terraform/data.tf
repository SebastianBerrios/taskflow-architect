# Managed data services: PostgreSQL, RabbitMQ and the secrets to reach them.

resource "aws_db_subnet_group" "this" {
  name       = var.name
  subnet_ids = aws_subnet.private[*].id
}

# A single instance with one database per service, as in Docker Compose.
resource "aws_db_instance" "this" {
  identifier     = var.name
  engine         = "postgres"
  engine_version = "17"
  instance_class = var.db_instance_class

  allocated_storage     = 20
  max_allocated_storage = 100
  storage_type          = "gp3"
  storage_encrypted     = true

  username = "taskflow_admin"
  # RDS generates and rotates the master password in Secrets Manager.
  manage_master_user_password = true

  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.this["database"].id]
  publicly_accessible    = false
  multi_az               = var.multi_az

  backup_retention_period   = 7
  deletion_protection       = var.deletion_protection
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.name}-final"

  enabled_cloudwatch_logs_exports = ["postgresql"]
  auto_minor_version_upgrade      = true
}

resource "random_password" "this" {
  for_each = toset([
    "api-db-password",
    "worker-db-password",
    "rabbitmq-password",
    "jwt-secret",
    "internal-token",
  ])

  length = 48
  # Amazon MQ forbids some symbols, and letters and digits are enough at this length.
  special = false
}

resource "aws_secretsmanager_secret" "this" {
  for_each = random_password.this

  name = "${var.name}/${each.key}"
}

resource "aws_secretsmanager_secret_version" "this" {
  for_each = random_password.this

  secret_id     = aws_secretsmanager_secret.this[each.key].id
  secret_string = each.value.result
}

resource "aws_mq_broker" "this" {
  broker_name        = var.name
  engine_type        = "RabbitMQ"
  engine_version     = "4.2"
  host_instance_type = var.broker_instance_type
  deployment_mode    = "SINGLE_INSTANCE"

  subnet_ids          = [aws_subnet.private[0].id]
  security_groups     = [aws_security_group.this["broker"].id]
  publicly_accessible = false

  auto_minor_version_upgrade = true

  user {
    username = "taskflow"
    password = random_password.this["rabbitmq-password"].result
  }

  logs {
    general = true
  }
}
