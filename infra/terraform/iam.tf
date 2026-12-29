# Least privilege: one execution role per task, limited to its own image,
# log group and secrets. The AWS managed policy would allow every one of them.

resource "aws_iam_role" "execution" {
  for_each = local.service_secrets

  name = "${var.name}-${each.key}-execution"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "execution" {
  for_each = local.service_secrets

  name = "execution"
  role = aws_iam_role.execution[each.key].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(
      [
        {
          Sid    = "WriteOwnLogs"
          Effect = "Allow"
          Action = ["logs:CreateLogStream", "logs:PutLogEvents"]
          Resource = [
            "${aws_cloudwatch_log_group.this[each.key].arn}:*",
          ]
        },
        {
          Sid    = "ReadOwnSecrets"
          Effect = "Allow"
          Action = ["secretsmanager:GetSecretValue"]
          # Strips the ":password::" key selector, which is not part of the ARN.
          Resource = [for arn in values(each.value) : replace(arn, ":password::", "")]
        },
      ],
      # db-bootstrap uses a public image and needs no registry access.
      contains(keys(aws_ecr_repository.this), each.key) ? [
        {
          Sid    = "RegistryLogin"
          Effect = "Allow"
          Action = ["ecr:GetAuthorizationToken"]
          # This action does not support resource-level permissions.
          Resource = ["*"]
        },
        {
          Sid    = "PullOwnImage"
          Effect = "Allow"
          Action = [
            "ecr:BatchCheckLayerAvailability",
            "ecr:BatchGetImage",
            "ecr:GetDownloadUrlForLayer",
          ]
          Resource = [aws_ecr_repository.this[each.key].arn]
        },
      ] : [],
    )
  })
}

# Deploys from GitHub Actions use short-lived OIDC credentials: there is no
# access key to leak.
resource "aws_iam_openid_connect_provider" "github" {
  count = var.github_repository == "" ? 0 : 1

  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "deploy" {
  count = var.github_repository == "" ? 0 : 1

  name = "${var.name}-deploy"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github[0].arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "repo:${var.github_repository}:ref:refs/heads/main"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "deploy" {
  count = var.github_repository == "" ? 0 : 1

  name = "deploy"
  role = aws_iam_role.deploy[0].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "RegistryLogin"
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = ["*"]
      },
      {
        Sid    = "PushImages"
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:CompleteLayerUpload",
          "ecr:InitiateLayerUpload",
          "ecr:PutImage",
          "ecr:UploadLayerPart",
        ]
        Resource = [for repository in aws_ecr_repository.this : repository.arn]
      },
      {
        Sid    = "TaskDefinitions"
        Effect = "Allow"
        Action = ["ecs:DescribeTaskDefinition", "ecs:RegisterTaskDefinition"]
        # Neither action supports resource-level permissions.
        Resource = ["*"]
      },
      {
        Sid      = "RollOutServices"
        Effect   = "Allow"
        Action   = ["ecs:DescribeServices", "ecs:UpdateService"]
        Resource = [aws_ecs_service.api.id, aws_ecs_service.worker.id]
      },
      {
        Sid      = "PassOnlyTheExecutionRoles"
        Effect   = "Allow"
        Action   = ["iam:PassRole"]
        Resource = [for role in aws_iam_role.execution : role.arn]
      },
      {
        Sid      = "PublishFrontend"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject", "s3:ListBucket", "s3:PutObject"]
        Resource = [aws_s3_bucket.web.arn, "${aws_s3_bucket.web.arn}/*"]
      },
      {
        Sid      = "InvalidateCache"
        Effect   = "Allow"
        Action   = ["cloudfront:CreateInvalidation"]
        Resource = [aws_cloudfront_distribution.this.arn]
      },
    ]
  })
}
