from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from pymongo.database import Database
from app.database.mongodb import get_db
from app.core.dependencies import get_current_user
from app.schemas.domain import GoalIn, GoalPatch
from app.services.serializers import serialize
from app.services import ai_client
router=APIRouter(prefix="/goals",tags=["Goals"])

def _sync_profile_goals(db:Database, user_id:str) -> None:
    now = datetime.now(timezone.utc)
    active_titles = [
        g["title"]
        for g in db.user_goals.find({"user_id":user_id,"status":"active"}).sort("priority",1).limit(50)
        if g.get("title")
    ]
    existing = db.user_profiles.find_one({"user_id":user_id}) or {}
    has_weight = existing.get("weight_kg") is not None and float(existing.get("weight_kg", 0)) > 0
    db.user_profiles.update_one(
        {"user_id":user_id},
        {
            "$set":{
                "fitness_goals":active_titles,
                "profile_completed":bool(has_weight and len(active_titles)>0),
                "updated_at":now,
            },
            "$setOnInsert":{"user_id":user_id,"units":"metric","created_at":now},
        },
        upsert=True,
    )

@router.post("",status_code=201)
def create_goal(data:GoalIn,user=Depends(get_current_user),db:Database=Depends(get_db)):
    doc=data.model_dump(mode="json"); now=datetime.now(timezone.utc); doc.update(user_id=user["id"],status="active",created_at=now,updated_at=now); r=db.user_goals.insert_one(doc); doc["id"]=str(r.inserted_id)
    _sync_profile_goals(db, user["id"])
    return doc
@router.get("")
def list_goals(status:str|None=None,user=Depends(get_current_user),db:Database=Depends(get_db)):
    q={"user_id":user["id"]};
    if status: q["status"]=status
    return [serialize(x) for x in db.user_goals.find(q).sort("priority",1).limit(200)]
def owned(goal_id,user,db):
    if not ObjectId.is_valid(goal_id): raise HTTPException(404,"Goal not found")
    d=db.user_goals.find_one({"_id":ObjectId(goal_id),"user_id":user["id"]})
    if not d: raise HTTPException(404,"Goal not found")
    return d
@router.get("/{goal_id}")
def get_goal(goal_id:str,user=Depends(get_current_user),db:Database=Depends(get_db)): return serialize(owned(goal_id,user,db))
@router.patch("/{goal_id}")
def patch_goal(goal_id:str,data:GoalPatch,user=Depends(get_current_user),db:Database=Depends(get_db)):
    owned(goal_id,user,db); patch=data.model_dump(exclude_unset=True,mode="json"); patch["updated_at"]=datetime.now(timezone.utc); db.user_goals.update_one({"_id":ObjectId(goal_id),"user_id":user["id"]},{"$set":patch})
    _sync_profile_goals(db, user["id"])
    return serialize(owned(goal_id,user,db))
@router.delete("/{goal_id}")
def delete_goal(goal_id:str,user=Depends(get_current_user),db:Database=Depends(get_db)):
    owned(goal_id,user,db); db.user_goals.update_one({"_id":ObjectId(goal_id),"user_id":user["id"]},{"$set":{"status":"archived","updated_at":datetime.now(timezone.utc)}})
    _sync_profile_goals(db, user["id"])
    return {"message":"Goal archived"}

@router.get("/{goal_id}/plan")
def get_goal_plan(goal_id:str,user=Depends(get_current_user),db:Database=Depends(get_db)):
    owned(goal_id,user,db)
    plan=db.fitness_plans.find_one({"user_id":user["id"],"goal_id":goal_id})
    return serialize(plan) if plan else None

@router.post("/{goal_id}/plan/generate")
async def generate_goal_plan(goal_id:str,user=Depends(get_current_user),db:Database=Depends(get_db)):
    goal=owned(goal_id,user,db)
    profile=db.user_profiles.find_one({"user_id":user["id"]}) or {}
    try:
        generated=await ai_client.generate_30_day_plan(serialize(goal), serialize(profile))
    except ai_client.AIUnavailable as exc:
        raise HTTPException(503, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Failed to generate 30-day plan: {exc}")
    now=datetime.now(timezone.utc)
    doc={
        "user_id":user["id"],
        "goal_id":goal_id,
        "goal_title":goal.get("title"),
        **generated,
        "updated_at":now,
    }
    db.fitness_plans.update_one(
        {"user_id":user["id"],"goal_id":goal_id},
        {"$set":doc,"$setOnInsert":{"created_at":now}},
        upsert=True,
    )
    saved=db.fitness_plans.find_one({"user_id":user["id"],"goal_id":goal_id})
    return serialize(saved)
