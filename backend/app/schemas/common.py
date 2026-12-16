from datetime import datetime, timezone
from pydantic import BaseModel, Field, ConfigDict

def utcnow(): return datetime.now(timezone.utc)
class MongoModel(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)
class Message(BaseModel):
    message: str
class RecordOut(BaseModel):
    id: str
    created_at: datetime | None = None
