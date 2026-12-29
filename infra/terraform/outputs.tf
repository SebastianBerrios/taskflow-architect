output "url" {
  description = "Public address of the application."
  value       = "https://${aws_cloudfront_distribution.this.domain_name}"
}

output "ecr_repositories" {
  value = { for name, repository in aws_ecr_repository.this : name => repository.repository_url }
}

output "web_bucket" {
  value = aws_s3_bucket.web.bucket
}

output "distribution_id" {
  value = aws_cloudfront_distribution.this.id
}

output "cluster" {
  value = aws_ecs_cluster.this.name
}

# What `aws ecs run-task` needs for the database bootstrap and the migrations.
output "one_off_task_network" {
  value = {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.this["api"].id]
  }
}

output "worker_task_network" {
  value = {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.this["worker"].id]
  }
}

output "deploy_role_arn" {
  value = one(aws_iam_role.deploy[*].arn)
}
