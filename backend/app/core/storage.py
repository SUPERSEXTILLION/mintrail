from pathlib import Path
from typing import Protocol

from app.core.config import Settings


class FileStorage(Protocol):
    def save(self, *, key: str, data: bytes) -> str: ...
    def delete(self, *, uri: str) -> None: ...


class LocalFileStorage:
    def __init__(self, base_dir: str):
        self.base_dir = Path(base_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def save(self, *, key: str, data: bytes) -> str:
        target = (self.base_dir / key).resolve()
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return str(target)

    def delete(self, *, uri: str) -> None:
        path = Path(uri)
        if path.is_file():
            path.unlink()


def build_storage(settings: Settings) -> FileStorage:
    # Local volume storage works cleanly both in Docker Compose and ephemeral Cloud Run scratch;
    # GCS storage integration plugs in here when google-cloud-storage is configured.
    return LocalFileStorage(settings.local_storage_dir)
