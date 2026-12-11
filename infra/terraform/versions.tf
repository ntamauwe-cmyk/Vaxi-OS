terraform {
  required_version = ">= 1.5.0"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.58"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

data "azurerm_client_config" "current" {}

resource "random_string" "suffix" {
  length  = 5
  upper   = false
  special = false
}

locals {
  suffix           = random_string.suffix.result
  cluster_name     = "vaxi-${var.environment}-${local.suffix}"
  identity_subject = "system:serviceaccount:${var.kubernetes_namespace}:${var.api_service_account}"
  tags             = merge(var.tags, {
    application = "VAXI OS"
    environment = var.environment
    managed_by  = "terraform"
  })
}
