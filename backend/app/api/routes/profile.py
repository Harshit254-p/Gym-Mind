from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from pymongo.database import Database
from app.database.mongodb import get_db
from app.core.dependencies import get_current_user
from app.schemas.domain import ProfileUpdate
from app.services.serializers import serialize
router=APIRouter(prefix="/profile",tags=["Profile"])

def _is_profile_completed(doc: dict | None) -> bool:
    if not doc:
        return False
    has_weight = doc.get("weight_kg") is not None and float(doc.get("weight_kg", 0)) > 0
    goals = [g for g in (doc.get("fitness_goals") or []) if str(g).strip()]
    return bool(has_weight and len(goals) > 0)

@router.get("")
def get_profile(user=Depends(get_current_user),db:Database=Depends(get_db)):
    doc = db.user_profiles.find_one({"user_id":user["id"]}) or {"user_id":user["id"]}
    doc["profile_completed"] = _is_profile_completed(doc)
    return serialize(doc)

@router.put("")
def update_profile(data:ProfileUpdate,user=Depends(get_current_user),db:Database=Depends(get_db)):
    now = datetime.now(timezone.utc)
    patch=data.model_dump(exclude_unset=True)
    for list_field in ("fitness_goals","health_problems","injuries","physical_limitations"):
        if list_field in patch and patch[list_field] is not None:
            patch[list_field] = [str(x).strip() for x in patch[list_field] if str(x).strip()]
    patch["updated_at"]=now
    db.user_profiles.update_one({"user_id":user["id"]},{"$set":patch,"$setOnInsert":{"user_id":user["id"],"created_at":now}},upsert=True)
    doc = db.user_profiles.find_one({"user_id":user["id"]})
    completed = _is_profile_completed(doc)
    if doc and doc.get("profile_completed") != completed:
        db.user_profiles.update_one({"user_id":user["id"]},{"$set":{"profile_completed":completed,"updated_at":now}})
        doc["profile_completed"] = completed
    return serialize(doc)
