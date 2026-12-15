variable "region" {
  description = "AWS region for the sandbox workload"
  type        = string
  default     = "us-east-1"
}

variable "github_subject_prefix" {
  description = "Immutable OIDC subject prefix: repo:OWNER@OWNER_ID/REPO@REPO_ID"
  type        = string
  default     = "repo:PaulDuvall@1619259/who-gets-the-keys@1443586681"
}

variable "github_repository" {
  description = "OWNER/REPO, used in job_workflow_ref conditions"
  type        = string
  default     = "PaulDuvall/who-gets-the-keys"
}

# The tenant whose main deploys the export app to the sandbox (docs/notes/tenant-deploy.md). Its repository was created
# 2026-12-15, after GitHub's 2026-07-15 change, so its subject carries the owner and repository IDs (docs/verification.md).
variable "tenant_subject_prefix" {
  description = "Immutable OIDC subject prefix of the deploying tenant: repo:OWNER@OWNER_ID/REPO@REPO_ID"
  type        = string
  default     = "repo:PaulDuvall@1619259/factory-tenant-export@1498128080"
}

variable "tenant_repository" {
  description = "OWNER/REPO of the deploying tenant, used in the deploy role's job_workflow_ref condition"
  type        = string
  default     = "PaulDuvall/factory-tenant-export"
}

variable "producer_inference_profile" {
  # Sonnet 4.6, not 5.5: on 2026-11-07 the sandbox account had a cross-region quota of 0 tokens per minute for every
  # Claude 4.7 and 5.x model, Sonnet 5.5 included, and 6,000,000 for Sonnet 4.6 (docs/verification.md, "Bedrock quota").
  description = "The one us. inference profile the runner producer's role may invoke (SPEC-001-R86), set as PRODUCER_MODEL"
  type        = string
  default     = "us.anthropic.claude-sonnet-4-6"

  validation {
    condition     = can(regex("^us\\.anthropic\\.[a-z0-9.:-]+$", var.producer_inference_profile))
    error_message = "The producer_inference_profile value must be a us.anthropic. inference profile ID."
  }
}
