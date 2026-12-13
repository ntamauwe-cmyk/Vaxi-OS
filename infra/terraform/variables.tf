variable "subscription_id" {
  type        = string
  description = "Azure subscription to provision into."
}

variable "resource_group_name" {
  type        = string
  description = "Dedicated VAXI OS resource group name."
}

variable "location" {
  type        = string
  description = "Azure region selected under the approved cloud plan."
}

variable "environment" {
  type        = string
  description = "Environment label; use isolated state and subscriptions for prod."
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be dev, staging, or prod."
  }
}

variable "istio_revision" {
  type        = string
  default     = "asm-1-30"
  description = "AKS Istio add-on revision; override with a revision supported in the selected region and AKS version."
  validation {
    condition     = can(regex("^asm-[0-9]+-[0-9]+$", var.istio_revision))
    error_message = "istio_revision must use the AKS add-on format asm-MAJOR-MINOR."
  }
}

variable "kubernetes_namespace" {
  type        = string
  default     = "vaxi"
  description = "Namespace used by the Helm release."
}

variable "api_service_account" {
  type        = string
  default     = "vaxi-api"
  description = "Kubernetes service account federated to the API managed identity."
}

variable "aks_vm_size" {
  type        = string
  default     = "Standard_D4s_v5"
  description = "Approved AKS worker VM size for this environment."
}

variable "aks_min_nodes" {
  type    = number
  default = 2
}

variable "aks_max_nodes" {
  type    = number
  default = 6
}

variable "vnet_address_space" {
  type    = list(string)
  default = ["10.42.0.0/16"]
}

variable "aks_subnet_prefixes" {
  type    = list(string)
  default = ["10.42.0.0/20"]
}

variable "tags" {
  type    = map(string)
  default = {}
}
