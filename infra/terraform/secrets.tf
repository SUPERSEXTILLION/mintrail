locals {
  secret_ids = {
    GEMINI_API_KEY       = "${var.service_name}-gemini-api-key"
    GOOGLE_CLIENT_ID     = "${var.service_name}-google-client-id"
    GOOGLE_CLIENT_SECRET = "${var.service_name}-google-client-secret"
    SESSION_SECRET       = "${var.service_name}-session-secret"
  }
}

resource "google_secret_manager_secret" "s" {
  for_each  = local.secret_ids
  project   = var.project_id
  secret_id = each.value

  replication {
    auto {}
  }

  depends_on = [google_project_service.api]
}

resource "google_secret_manager_secret_iam_member" "runtime_access" {
  for_each  = google_secret_manager_secret.s
  project   = var.project_id
  secret_id = each.value.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}
