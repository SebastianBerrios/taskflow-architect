# Security rules of the design, checked without an AWS account: the provider is
# mocked, so nothing is created. Run with `terraform test`.

mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["us-east-1a", "us-east-1b"] }
  }

  mock_resource "aws_db_instance" {
    defaults = {
      address            = "db.example.internal"
      port               = 5432
      master_user_secret = [{ secret_arn = "arn:aws:secretsmanager:us-east-1:123456789012:secret:rds-master" }]
    }
  }

  mock_resource "aws_mq_broker" {
    defaults = {
      instances = [{ endpoints = ["amqps://broker.example.internal:5671"] }]
    }
  }

  # Attributes that other resources validate as ARNs.
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::123456789012:role/mock" }
  }
  mock_resource "aws_iam_openid_connect_provider" {
    defaults = { arn = "arn:aws:iam::123456789012:oidc-provider/mock" }
  }
  mock_resource "aws_lb" {
    defaults = { arn = "arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/mock/1" }
  }
  mock_resource "aws_lb_target_group" {
    defaults = { arn = "arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/mock/1" }
  }
  mock_resource "aws_service_discovery_service" {
    defaults = { arn = "arn:aws:servicediscovery:us-east-1:123456789012:service/mock" }
  }
  mock_resource "aws_sns_topic" {
    defaults = { arn = "arn:aws:sns:us-east-1:123456789012:mock" }
  }
}

variables {
  github_repository = "example/taskflow"
}

run "data_is_private_and_encrypted" {
  assert {
    condition     = !aws_db_instance.this.publicly_accessible && aws_db_instance.this.storage_encrypted
    error_message = "The database must be private and encrypted."
  }

  assert {
    condition     = !aws_mq_broker.this.publicly_accessible
    error_message = "The broker must be private."
  }

  assert {
    condition = alltrue([
      aws_s3_bucket_public_access_block.web.block_public_acls,
      aws_s3_bucket_public_access_block.web.block_public_policy,
      aws_s3_bucket_public_access_block.web.ignore_public_acls,
      aws_s3_bucket_public_access_block.web.restrict_public_buckets,
    ])
    error_message = "The frontend bucket must only be readable through CloudFront."
  }
}

run "nothing_that_runs_is_exposed" {
  assert {
    condition = (
      !aws_ecs_service.api.network_configuration[0].assign_public_ip &&
      !aws_ecs_service.worker.network_configuration[0].assign_public_ip
    )
    error_message = "Tasks must not have public addresses."
  }

  assert {
    condition     = aws_lb.api.internal
    error_message = "The load balancer must only be reachable through CloudFront."
  }
}

run "each_service_reads_only_its_secrets" {
  assert {
    condition = !strcontains(
      aws_iam_role_policy.execution["api"].policy,
      aws_secretsmanager_secret.this["worker-db-password"].arn,
    )
    error_message = "The API must not read the worker's database password."
  }

  assert {
    condition = alltrue([
      for secret in ["api-db-password", "jwt-secret"] :
      !strcontains(aws_iam_role_policy.execution["worker"].policy, aws_secretsmanager_secret.this[secret].arn)
    ])
    error_message = "The worker must not read the API's secrets."
  }

  assert {
    condition = alltrue(flatten([
      for policy in aws_iam_role_policy.execution : [
        for statement in jsondecode(policy.policy).Statement :
        statement.Sid == "RegistryLogin" || !contains(statement.Resource, "*")
      ]
    ]))
    error_message = "Only the registry login may use a wildcard resource."
  }
}

run "deploys_are_limited_to_the_main_branch" {
  assert {
    condition = strcontains(
      aws_iam_role.deploy[0].assume_role_policy,
      "repo:example/taskflow:ref:refs/heads/main",
    )
    error_message = "Only the main branch may assume the deploy role."
  }
}
