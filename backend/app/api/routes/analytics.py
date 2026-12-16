from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends
from pymongo.database import Database
from app.database.mongodb import get_db
from app.core.dependencies import get_current_user
router=APIRouter(prefix="/analytics",tags=["Analytics"])
@router.get("/dashboard")
def dashboard(user=Depends(get_current_user),db:Database=Depends(get_db)):
    uid=user["id"]; since=datetime.now(timezone.utc)-timedelta(days=30)
    def count(c,q): return db[c].count_documents({"user_id":uid,**q})
    weights=list(db.progress_records.find({"user_id":uid}).sort("recorded_at",-1).limit(2))
    active_goals=count("user_goals",{"status":"active"})
    return {"active_goals":active_goals,"workouts_last_30_days":count("workout_logs",{"started_at":{"$gte":since}}),"nutrition_logs_last_30_days":count("nutrition_logs",{"consumed_at":{"$gte":since}}),"strength_records_last_30_days":count("strength_records",{"recorded_at":{"$gte":since}}),"latest_weight_kg":weights[0].get("weight_kg") if weights else None,"previous_weight_kg":weights[1].get("weight_kg") if len(weights)>1 else None,"generated_at":datetime.now(timezone.utc)}
