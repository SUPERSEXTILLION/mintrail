output "service_url" {
  description = "Cloud Run HTTPS URL for the Mintrail landing page and console"
  value       = google_cloud_run_v2_service.mintrail.uri
}

output "oauth_redirect_uri" {
  description = "Add this exact URI as an Authorized Redirect URI in your Google OAuth 2.0 Client"
  value       = "${trimsuffix(var.public_base_url, "/")}/api/v1/auth/google/callback"
}

output "artifact_registry_repo" {
  description = "Docker image repository path"
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.mintrail.repository_id}"
}

output "vault_bucket" {
  description = "Private GCS bucket holding Litestream SQLite WAL backups"
  value       = google_storage_bucket.vault.name
}
