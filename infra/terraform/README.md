# VAXI OS Azure foundation

This Terraform root provisions the Azure AKS/ACR base, a dedicated VAXI resource group and network, an Azure Key Vault, private blob storage, the API's user-assigned workload identity, least-privilege Key Vault and Blob roles, and the AKS OIDC federation for the `vaxi/vaxi-api` Kubernetes service account.

It deliberately does not create or migrate the managed PostgreSQL, Redis, Elasticsearch, or Qdrant services. Configure those approved data-plane services in the organization's existing Azure accounts and put only their service endpoints and credentials into the runtime secret manager. This root never writes provider keys, database passwords, OIDC client secrets, or API credentials to Terraform state.

## Prerequisites

- An Azure subscription with permissions to create resource groups, AKS, ACR, Key Vault, Blob Storage, user-assigned identities, and role assignments.
- Terraform 1.5 or newer and Azure CLI.
- A remote Terraform backend with versioning, encryption, locking, restricted access, and separate state keys for development, staging, and production. Do not use a local production state file.
- An operator-approved Azure region, AKS SKU and node size, network ranges, domain/TLS setup, and cost budget.

## Review and apply

Create a dedicated state storage account/container first, with blob versioning, soft delete, private network access, and operator-only RBAC. The storage account name and resource group are supplied to Terraform at initialization; state keys must differ for each environment. Create a non-secret `terraform.tfvars` for the target environment, initialize the Azure AD authenticated backend, and inspect the full plan before applying:

```hcl
subscription_id     = "<approved subscription id>"
resource_group_name = "vaxi-dev"
location            = "<approved Azure region>"
environment         = "dev"
aks_min_nodes        = 2
aks_max_nodes        = 4
```

```sh
terraform init \
  -backend-config="resource_group_name=<state resource group>" \
  -backend-config="storage_account_name=<state storage account>" \
  -backend-config="container_name=<state container>" \
  -backend-config="key=vaxi-dev.tfstate"
terraform fmt -check
terraform validate
terraform plan -out=vaxi.tfplan
terraform show vaxi.tfplan
terraform apply vaxi.tfplan
```

Terraform was not available in the current workspace, and no Azure subscription or cloud credentials were supplied. The configuration therefore remains unapplied and must pass `fmt`, `validate`, provider policy checks, and an operator-reviewed plan in the target subscription before provisioning.

## Connect AKS workloads

Use Terraform outputs to set `api.serviceAccount.workloadIdentityClientId` in Helm and create the required Kubernetes runtime Secret through the approved secret-management pipeline. Set `AZURE_KEY_VAULT_URL` and `AZURE_STORAGE_ACCOUNT_URL` in that secret; `DefaultAzureCredential` uses the federated workload identity. Keep the API image pull path on ACR role-based access. Restrict Key Vault and Storage network access using private endpoints and approved private DNS before production traffic is enabled.

The OpenTelemetry OTLP collector endpoint, OIDC issuer/audience/JWKS, API and browser origins, database endpoints, Redis, Elasticsearch, Qdrant, ClamAV, embedding route, and provider quota limits must also be supplied in the API runtime Secret. The chart does not create placeholder credentials.
