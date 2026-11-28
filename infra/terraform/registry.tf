resource "google_artifact_registry_repository" "mintrail" {
  project       = var.project_id
  location      = var.region
  repository_id = var.service_name
  description   = "Container images for ${var.app_name}"
  format        = "DOCKER"

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }

  depends_on = [google_project_service.api]
}
