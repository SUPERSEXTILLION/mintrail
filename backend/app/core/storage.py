import logging
from pathlib import Path
from typing import Protocol

from app.core.config import Settings

logger = logging.getLogger("mintrail.storage")


class FileStorage(Protocol):
    def save(self, *, key: str, data: bytes) -> str: ...
    def delete(self, *, uri: str) -> None: ...


class LocalFileStorage:
    def __init__(self, base_dir: str):
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _safe_target(self, key: str) -> Path:
        clean_key = key.lstrip("/\\")
        target = (self.base_dir / clean_key).resolve()
        if not target.is_relative_to(self.base_dir):
            raise ValueError("Storage path escapes configured upload directory")
        return target

    def save(self, *, key: str, data: bytes) -> str:
        target = self._safe_target(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return str(target)

    def delete(self, *, uri: str) -> None:
        if not uri:
            return
        path = Path(uri).resolve()
        if not path.is_relative_to(self.base_dir):
            raise ValueError("Refusing to delete file outside configured upload directory")
        if path.is_file():
            path.unlink()


class GCSFileStorage:
    def __init__(self, bucket_name: str, prefix: str = "uploads"):
        from google.cloud import storage  # type: ignore[import-untyped]

        self.bucket_name = bucket_name
        self.prefix = prefix.strip("/")
        self._client = storage.Client()
        self._bucket = self._client.bucket(bucket_name)

    def save(self, *, key: str, data: bytes) -> str:
        clean_key = key.lstrip("/\\")
        if ".." in Path(clean_key).parts:
            raise ValueError("Storage key cannot contain parent traversal segments")
        blob_path = f"{self.prefix}/{clean_key}" if self.prefix else clean_key
        blob = self._bucket.blob(blob_path)
        blob.upload_from_string(data)
        return f"gs://{self.bucket_name}/{blob_path}"

    def delete(self, *, uri: str) -> None:
        prefix = f"gs://{self.bucket_name}/"
        if not uri.startswith(prefix):
            return
        blob_path = uri[len(prefix) :]
        blob = self._bucket.blob(blob_path)
        if blob.exists():
            blob.delete()


def build_storage(settings: Settings) -> FileStorage:
    if settings.storage_backend == "gcs":
        if not settings.gcs_bucket.strip():
            logger.warning("STORAGE_BACKEND=gcs requested without GCS_BUCKET; falling back to local storage")
            return LocalFileStorage(settings.local_storage_dir)
        try:
            return GCSFileStorage(settings.gcs_bucket.strip())
        except ImportError:
            logger.warning(
                "google-cloud-storage is not installed; falling back to local storage for %s",
                settings.gcs_bucket,
            )
            return LocalFileStorage(settings.local_storage_dir)
    return LocalFileStorage(settings.local_storage_dir)
