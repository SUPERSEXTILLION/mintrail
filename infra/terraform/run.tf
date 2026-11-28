locals {
  run_plain_env = {
    APP_NAME                = var.app_name
    APP_ENV                 = "production"
    PUBLIC_BASE_URL         = var.public_base_url
    SHOW_PUBLIC_LANDING     = tostring(var.show_public_landing)
    AUTH_MODE               = "google_oauth"
    ALLOWED_EMAILS          = var.allowed_emails
    SESSION_COOKIE_SECURE   = "true"
    STORAGE_BACKEND         = "gcs"
    GCS_BUCKET              = google_storage_bucket.vault.name
    AUTO_PURGE_FILES        = tostring(var.auto_purge_files)
    GCP_PROJECT_ID          = var.project_id
    VERTEX_LOCATION         = var.vertex_location
    GEMINI_MODEL_FAST       = var.gemini_model_fast
    GEMINI_MODEL_VISION     = var.gemini_model_vision
    GEMINI_MODEL_RECONCILER = var.gemini_model_reconciler
    GEMINI_MODEL_ADVISOR    = var.gemini_model_advisor
  }
}

resource "google_cloud_run_v2_service" "mintrail" {
  project             = var.project_id
  location            = var.region
  name                = var.service_name
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = true

  template {
    service_account = google_service_account.runtime.email
    timeout         = "300s"

    scaling {
      min_instance_count = 0
      # Required for single-writer SQLite + Litestream GCS replication
      max_instance_count = 1
    }

    containers {
      image = var.image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
        # Keep CPU allocated during background statement ingestion even if the SSE browser tab closes
        cpu_idle = false
      }

      startup_probe {
        http_get {
          path = "/api/v1/health"
        }
        initial_delay_seconds = 3
        period_seconds        = 5
        failure_threshold     = 12
      }

      liveness_probe {
        http_get {
          path = "/api/v1/health"
        }
        period_seconds = 30
      }

      dynamic "env" {
        for_each = local.run_plain_env
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = local.secret_ids
        content {
          name = env.key
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.s[env.key].secret_id
              version = "latest"
            }
          }
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [
      template[0].containers[0].image,
      client,
      client_version,
      annotations,
      labels,
      template[0].annotations,
      template[0].labels,
    ]
  }

  depends_on = [
    google_project_service.api,
    google_secret_manager_secret_iam_member.runtime_access,
    google_storage_bucket_iam_member.runtime_vault,
    google_project_iam_member.runtime_vertex_ai,
  ]
}

# Public HTTPS ingress is required so visitors reach the landing/sign-in page;
# access to all data routes is strictly enforced by Google OAuth + ALLOWED_EMAILS.
resource "google_cloud_run_v2_service_iam_member" "public" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.mintrail.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

resource "google_cloud_run_domain_mapping" "landing" {
  count    = var.custom_domain != "" ? 1 : 0
  project  = var.project_id
  location = var.region
  name     = var.custom_domain

  metadata {
    namespace = var.project_id
  }

  spec {
    route_name = google_cloud_run_v2_service.mintrail.name
  }

  depends_on = [google_cloud_run_v2_service.mintrail]
}
