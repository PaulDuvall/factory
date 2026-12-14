terraform {
  required_version = ">= 1.11.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.69"
    }
  }

  # Partial configuration: the bucket name carries the account ID, so it is passed at init with
  # -backend-config=bucket=who-gets-the-keys-tfstate-<account>-us-east-1-an, the bucket infra/factory's state is in.
  # Under sandbox/, the deploy role's only state prefix (infra/factory/iam.tf, statement State).
  backend "s3" {
    key          = "sandbox/tenant/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      project = "who-gets-the-keys"
      managed = "terraform"
    }
  }
}
