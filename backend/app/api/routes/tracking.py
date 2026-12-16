from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from pymongo.database import Database
from app.database.mongodb import get_db
from app.core.dependencies import require_health_consent
from app.schemas.domain import WeightRecordIn, StrengthRecordIn, EnduranceRecordIn, WorkoutIn, NutritionIn, SetbackIn, AchievementIn, WeeklyReviewIn
from app.services.serializers import serialize
router=APIRouter(prefix="/tracking",tags=["Tracking"])
COLLECTIONS={"weight":"progress_records","strength":"strength_records","endurance":"endurance_records","workouts":"workout_logs","nutrition":"nutrition_logs","setbacks":"setback_records","achievements":"achievements","weekly-reviews":"weekly_reviews"}
MODELS={"weight":WeightRecordIn,"strength":StrengthRecordIn,"endurance":EnduranceRecordIn,"workouts":WorkoutIn,"nutrition":NutritionIn,"setbacks":SetbackIn,"achievements":AchievementIn,"weekly-reviews":WeeklyReviewIn}
@router.post("/{kind}",status_code=201)
def create_record(kind:str,payload:dict,user=Depends(require_health_consent),db:Database=Depends(get_db)):
    if kind not in MODELS: from fastapi import HTTPException; raise HTTPException(404,"Unknown tracking category")
    data=MODELS[kind].model_validate(payload).model_dump(mode="json"); data.update(user_id=user["id"],created_at=datetime.now(timezone.utc)); result=db[COLLECTIONS[kind]].insert_one(data); data["id"]=str(result.inserted_id); return data
@router.get("/{kind}")
def list_records(kind:str,limit:int=50,user=Depends(require_health_consent),db:Database=Depends(get_db)):
    from fastapi import HTTPException
    if kind not in COLLECTIONS: raise HTTPException(404,"Unknown tracking category")
    return [serialize(x) for x in db[COLLECTIONS[kind]].find({"user_id":user["id"]}).sort("created_at",-1).limit(max(1,min(limit,200)))]
