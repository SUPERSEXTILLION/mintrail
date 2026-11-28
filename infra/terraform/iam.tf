resource "google_service_account" "runtime" {
  project      = var.project_id
  account_id   = "${var.service_name}-run"
  display_name = "${var.app_name} Cloud Run runtime service account"

  depends_on = [google_project_service.api]
}
