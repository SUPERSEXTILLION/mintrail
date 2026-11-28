variable "project_id" {
  description = "GCP project ID for hosting Mintline"
  type        = string
}

variable "region" {
  description = "GCP region (asia-south1 Mumbai recommended for India)"
  type        = string
  default     = "asia-south1"
}

variable "service_name" {
  description = "Cloud Run service name"
  type        = string
  default     = "mintline-finance"
}

variable "app_name" {
  description = "Display name shown on the landing page and navigation"
  type        = string
  default     = "Mintline"
}

variable "image" {
  description = "Container image URI in Artifact Registry (updated by CI/CD or manual push)"
  type        = string
}

variable "public_base_url" {
  description = "External HTTPS URL (Cloud Run URL or custom domain) used for Google OAuth callback"
  type        = string
}

variable "allowed_emails" {
  description = "Comma-separated allowlist of Google email addresses permitted to sign in"
  type        = string
}

variable "show_public_landing" {
  description = "Render the public landing showcase alongside the Google Sign-In card"
  type        = bool
  default     = true
}

variable "custom_domain" {
  description = "Optional verified custom domain mapped to the Cloud Run landing service (leave blank to use default run.app URL)"
  type        = string
  default     = ""
}

variable "vertex_location" {
  description = "Vertex AI endpoint location (e.g., global, asia-south1, us-central1)"
  type        = string
  default     = "global"
}

variable "gemini_model_fast" {
  type    = string
  default = "gemini-4-hydrogen"
}

variable "gemini_model_vision" {
  type    = string
  default = "gemini-4-argon"
}

variable "gemini_model_reconciler" {
  type    = string
  default = "gemini-4-carbon"
}

variable "gemini_model_advisor" {
  type    = string
  default = "gemini-4-neon"
}

variable "auto_purge_files" {
  description = "Delete raw statement files immediately after balance-verified ingestion"
  type        = bool
  default     = false
}
