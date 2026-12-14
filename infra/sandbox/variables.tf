variable "region" {
  description = "AWS region for the sandbox workload"
  type        = string
  default     = "us-east-1"
}

variable "artifact_path" {
  description = "Path to the Lambda zip built and attested by pipeline.yml"
  type        = string
  default     = "../../dist/function.zip"
}

variable "artifact_sha256" {
  description = "Base64 SHA-256 of the Lambda zip, passed by pipeline.yml"
  type        = string
  default     = ""
}
