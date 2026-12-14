# The tenant stack: the export app's table, log group, function and the function's role, inside the boundary in iam.tf.
# The pipeline's deploy job applies it. The factory stack in infra/factory holds the identities and the KMS key, which
# this stack reads by its alias (docs/notes/factory-stk.md).
locals {
  function_name = "who-gets-the-keys-export"
  role_path     = "/who-gets-the-keys/"
}

# The factory stack's key for the table and the log group. Reading it needs kms:ListAliases and kms:DescribeKey, which
# the deploy role holds.
data "aws_kms_alias" "sandbox" {
  name = "alias/who-gets-the-keys-sandbox"
}

resource "aws_dynamodb_table" "export_jobs" {
  name                        = "export_jobs"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "job_id"
  deletion_protection_enabled = true

  attribute {
    name = "job_id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  server_side_encryption {
    enabled     = true
    kms_key_arn = data.aws_kms_alias.sandbox.target_key_arn
  }
}

resource "aws_cloudwatch_log_group" "export" {
  name              = "/aws/lambda/${local.function_name}"
  retention_in_days = 14
  kms_key_id        = data.aws_kms_alias.sandbox.target_key_arn
}

resource "aws_iam_role" "export_lambda" {
  name                 = "who-gets-the-keys-export-lambda"
  path                 = local.role_path
  permissions_boundary = aws_iam_policy.export_lambda_boundary.arn
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "export_lambda_logs" {
  name = "logs"
  role = aws_iam_role.export_lambda.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource = "${aws_cloudwatch_log_group.export.arn}:*"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "export_lambda_xray" {
  role       = aws_iam_role.export_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/AWSXRayDaemonWriteAccess"
}

resource "aws_lambda_function" "export" {
  function_name    = local.function_name
  role             = aws_iam_role.export_lambda.arn
  runtime          = "nodejs24.x"
  handler          = "handler.handler"
  filename         = var.artifact_path
  source_code_hash = var.artifact_sha256
  memory_size      = 512
  timeout          = 10
  architectures    = ["arm64"]

  tracing_config {
    mode = "Active"
  }

  logging_config {
    log_format = "JSON"
    log_group  = aws_cloudwatch_log_group.export.name
  }
}
