import os
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = (
    PACKAGE_DIR.parents[2] if len(PACKAGE_DIR.parents) > 2 else PACKAGE_DIR.parent
)


def _load_env_file(path: Path) -> None:
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.removeprefix("export ").split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("'\""))


_load_env_file(PROJECT_ROOT / ".env")


@dataclass
class Settings:
    app_name: str = os.getenv("OWGEO_APP_NAME", "GeoSpatial Capabilities API")
    environment: str = os.getenv("OWGEO_ENVIRONMENT", "development")
    api_prefix: str = os.getenv("OWGEO_API_PREFIX", "/api")
    data_dir: Path = Path(os.getenv("OWGEO_DATA_DIR", str(PROJECT_ROOT / "data")))
    database_url: str | None = os.getenv("OWGEO_DATABASE_URL") or None
    max_upload_mb: int = int(os.getenv("OWGEO_MAX_UPLOAD_MB", "50"))
    preview_rows: int = int(os.getenv("OWGEO_PREVIEW_ROWS", "30"))
    cors_origins: str = os.getenv(
        "OWGEO_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    )
    proxy_token: str = os.getenv("OWGEO_PROXY_TOKEN", "")

    @cached_property
    def upload_dir(self) -> Path:
        return self.data_dir / "uploads"

    @cached_property
    def cleaned_dir(self) -> Path:
        return self.data_dir / "cleaned"

    @cached_property
    def analysis_dir(self) -> Path:
        return self.data_dir / "analyses"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def sqlalchemy_database_url(self) -> str:
        return self.database_url or f"sqlite:///{(self.data_dir / 'metadata.db').as_posix()}"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def ensure_directories(self) -> None:
        for directory in (self.data_dir, self.upload_dir, self.cleaned_dir, self.analysis_dir):
            directory.mkdir(parents=True, exist_ok=True)


settings = Settings()
