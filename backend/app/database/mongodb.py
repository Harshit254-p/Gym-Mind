
from pymongo import MongoClient
from pymongo.database import Database

try:
    import certifi
except ImportError:  # pragma: no cover - optional fallback if certifi isn't installed
    certifi = None

from app.config import settings


_client: MongoClient | None = None


def connect_db() -> None:
    global _client

    client_kwargs = {
        "serverSelectionTimeoutMS": 5000,
        "tz_aware": True,
    }
    if certifi is not None and (
        settings.mongodb_uri.startswith("mongodb+srv://")
        or "tls=true" in settings.mongodb_uri.lower()
        or "ssl=true" in settings.mongodb_uri.lower()
    ):
        client_kwargs["tlsCAFile"] = certifi.where()

    _client = MongoClient(
        settings.mongodb_uri,
        **client_kwargs,
    )

    # Verify MongoDB connection
    _client.admin.command("ping")

    # Create indexes safely
    create_indexes(_client[settings.mongodb_database])


def close_db() -> None:
    global _client

    if _client is not None:
        _client.close()
        _client = None


def get_db() -> Database:
    if _client is None:
        raise RuntimeError("Database is not connected")

    return _client[settings.mongodb_database]


def ensure_index(
    collection,
    keys,
    unique: bool = False,
    name: str | None = None
) -> None:
    """
    Create an index only if an equivalent index does not
    already exist. Existing index names are preserved.
    """

    existing_indexes = list(collection.list_indexes())

    for index in existing_indexes:
        existing_keys = list(index["key"].items())

        if existing_keys == keys:
            existing_unique = bool(index.get("unique", False))

            if existing_unique == unique:
                # Equivalent index already exists.
                return

            raise RuntimeError(
                f"Index conflict in collection '{collection.name}'. "
                f"Existing index: '{index['name']}', "
                f"keys: {existing_keys}, "
                f"unique: {existing_unique}. "
                f"Required unique: {unique}."
            )

    index_options = {"unique": unique}

    if name:
        index_options["name"] = name

    collection.create_index(keys, **index_options)


def create_indexes(db: Database) -> None:

    # User indexes
    ensure_index(
        db.users,
        [("email", 1)],
        unique=True,
        name="uq_users_email"
    )

    # User profile indexes
    ensure_index(
        db.user_profiles,
        [("user_id", 1)],
        unique=True,
        name="uq_profile_user_id"
    )

    # User-related collection indexes
    collections = [
        "health_assessments",
        "consent_records",
        "user_goals",
        "progress_records",
        "strength_records",
        "endurance_records",
        "workout_logs",
        "nutrition_logs",
        "conversations",
        "ai_recommendations",
        "setback_records",
        "achievements",
        "weekly_reviews",
        "ai_jobs",
        "fitness_plans",
        "video_analyses",
    ]

    for collection_name in collections:
        ensure_index(
            db[collection_name],
            [
                ("user_id", 1),
                ("created_at", -1)
            ],
            name=f"idx_{collection_name}_user_created"
        )

    # AI job indexes
    ensure_index(
        db.ai_jobs,
        [
            ("status", 1),
            ("created_at", 1)
        ],
        name="idx_ai_jobs_status_created"
    )

    ensure_index(
        db.ai_jobs,
        [("job_id", 1)],
        unique=True,
        name="uq_ai_jobs_job_id"
    )
