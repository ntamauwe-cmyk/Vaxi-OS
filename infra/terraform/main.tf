resource "azurerm_resource_group" "vaxi" {
  name     = var.resource_group_name
  location = var.location
  tags     = local.tags
}

resource "azurerm_virtual_network" "vaxi" {
  name                = "vaxi-${var.environment}-network"
  location            = azurerm_resource_group.vaxi.location
  resource_group_name = azurerm_resource_group.vaxi.name
  address_space       = var.vnet_address_space
  tags                = local.tags
}

resource "azurerm_subnet" "aks" {
  name                 = "aks-nodes"
  resource_group_name  = azurerm_resource_group.vaxi.name
  virtual_network_name = azurerm_virtual_network.vaxi.name
  address_prefixes     = var.aks_subnet_prefixes
}

resource "azurerm_container_registry" "vaxi" {
  name                          = "vaxi${var.environment}${local.suffix}"
  resource_group_name           = azurerm_resource_group.vaxi.name
  location                      = azurerm_resource_group.vaxi.location
  sku                           = var.environment == "prod" ? "Premium" : "Standard"
  admin_enabled                 = false
  public_network_access_enabled = true
  tags                          = local.tags
}

resource "azurerm_user_assigned_identity" "api" {
  name                = "vaxi-${var.environment}-api"
  resource_group_name = azurerm_resource_group.vaxi.name
  location            = azurerm_resource_group.vaxi.location
  tags                = local.tags
}

resource "azurerm_key_vault" "vaxi" {
  name                          = "vaxi-${var.environment}-${local.suffix}"
  location                      = azurerm_resource_group.vaxi.location
  resource_group_name           = azurerm_resource_group.vaxi.name
  tenant_id                     = data.azurerm_client_config.current.tenant_id
  sku_name                      = "standard"
  enable_rbac_authorization     = true
  soft_delete_retention_days    = 90
  purge_protection_enabled      = true
  public_network_access_enabled = true
  tags                          = local.tags
}

resource "azurerm_storage_account" "assets" {
  name                            = "vaxi${var.environment}${local.suffix}"
  resource_group_name             = azurerm_resource_group.vaxi.name
  location                        = azurerm_resource_group.vaxi.location
  account_tier                    = "Standard"
  account_replication_type        = var.environment == "prod" ? "ZRS" : "LRS"
  min_tls_version                 = "TLS1_2"
  https_traffic_only_enabled      = true
  allow_nested_items_to_be_public = false
  shared_access_key_enabled       = false
  default_to_oauth_authentication = true
  tags                            = local.tags
}

resource "azurerm_storage_container" "assets" {
  name                  = "vaxi-assets"
  storage_account_id    = azurerm_storage_account.assets.id
  container_access_type = "private"
}

resource "azurerm_kubernetes_cluster" "vaxi" {
  name                = local.cluster_name
  location            = azurerm_resource_group.vaxi.location
  resource_group_name = azurerm_resource_group.vaxi.name
  dns_prefix          = local.cluster_name
  sku_tier            = var.environment == "prod" ? "Standard" : "Free"

  default_node_pool {
    name                 = "system"
    vm_size              = var.aks_vm_size
    auto_scaling_enabled = true
    min_count            = var.aks_min_nodes
    max_count            = var.aks_max_nodes
    vnet_subnet_id       = azurerm_subnet.aks.id
    os_disk_type         = "Managed"
    os_disk_size_gb      = 128
    max_pods             = 50
    upgrade_settings {
      max_surge = "33%"
    }
  }

  identity {
    type = "SystemAssigned"
  }

  network_profile {
    network_plugin    = "azure"
    network_policy    = "azure"
    load_balancer_sku = "standard"
    outbound_type     = "loadBalancer"
  }

  service_mesh_profile {
    mode      = "Istio"
    revisions = [var.istio_revision]
  }

  oidc_issuer_enabled               = true
  workload_identity_enabled         = true
  role_based_access_control_enabled = true

  tags       = local.tags
  depends_on = [azurerm_subnet.aks]
}

resource "azurerm_role_assignment" "api_keyvault_reader" {
  scope                = azurerm_key_vault.vaxi.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}

resource "azurerm_role_assignment" "api_blob_writer" {
  scope                = azurerm_storage_account.assets.id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}

resource "azurerm_role_assignment" "aks_acr_pull" {
  scope                = azurerm_container_registry.vaxi.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_kubernetes_cluster.vaxi.kubelet_identity[0].object_id
}

resource "azurerm_federated_identity_credential" "api" {
  name                = "vaxi-${var.environment}-api-workload"
  resource_group_name = azurerm_resource_group.vaxi.name
  parent_id           = azurerm_user_assigned_identity.api.id
  audience            = ["api://AzureADTokenExchange"]
  issuer              = azurerm_kubernetes_cluster.vaxi.oidc_issuer_url
  subject             = local.identity_subject
}
