# Each security group only accepts traffic from the component that needs it:
#
#   CloudFront -> alb -> api -> worker
#                        api/worker -> database, broker

data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}

resource "aws_security_group" "this" {
  for_each = toset(["alb", "api", "worker", "database", "broker"])

  name        = "${var.name}-${each.key}"
  description = "TaskFlow ${each.key}"
  vpc_id      = aws_vpc.this.id

  tags = { Name = "${var.name}-${each.key}" }
}

resource "aws_vpc_security_group_ingress_rule" "alb_from_cloudfront" {
  security_group_id = aws_security_group.this["alb"].id
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront.id
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
}

locals {
  internal_traffic = {
    api_from_alb         = { to = "api", from = "alb", port = 3000 }
    worker_from_api      = { to = "worker", from = "api", port = 8000 }
    database_from_api    = { to = "database", from = "api", port = 5432 }
    database_from_worker = { to = "database", from = "worker", port = 5432 }
    broker_from_api      = { to = "broker", from = "api", port = 5671 }
    broker_from_worker   = { to = "broker", from = "worker", port = 5671 }
  }
}

resource "aws_vpc_security_group_ingress_rule" "internal" {
  for_each = local.internal_traffic

  security_group_id            = aws_security_group.this[each.value.to].id
  referenced_security_group_id = aws_security_group.this[each.value.from].id
  from_port                    = each.value.port
  to_port                      = each.value.port
  ip_protocol                  = "tcp"
}

# The load balancer and the tasks start connections (ECR, Secrets Manager,
# CloudWatch); the database and the broker only answer.
resource "aws_vpc_security_group_egress_rule" "outbound" {
  for_each = toset(["alb", "api", "worker"])

  security_group_id = aws_security_group.this[each.key].id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}
