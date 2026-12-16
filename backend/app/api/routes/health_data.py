from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pymongo.database import Database
from app.database.mongodb import get_db
from app.core.dependencies import get_current_user, require_health_consent
from app.schemas.domain import ConsentIn, HealthAssessmentIn
from app.services.serializers import serialize
router=APIRouter(tags=["Health data and consent"])
@router.post("/consent")
def save_consent(data:ConsentIn,user=Depends(get_current_user),db:Database=Depends(get_db)):
    now=datetime.now(timezone.utc)
    db.consent_records.update_one({"user_id":user["id"]},{"$set":{"health_data":data.health_data,"ai_processing":data.ai_processing,"terms_version":data.terms_version,"consented_at":now,"withdrawn_at":None},"$setOnInsert":{"user_id":user["id"]}},upsert=True)
    return {"health_data":data.health_data,"ai_processing":data.ai_processing,"consented_at":now,"withdrawn_at":None}
@router.get("/consent")
def get_consent(user=Depends(get_current_user),db:Database=Depends(get_db)):
    active = db.consent_records.find_one({"user_id":user["id"],"health_data":True,"withdrawn_at":None},{"_id":0})
    if active:
        return serialize(active)
    latest = db.consent_records.find_one({"user_id":user["id"]},{"_id":0},sort=[("consented_at",-1)])
    return serialize(latest or {"health_data":False,"ai_processing":False})
@router.post("/consent/withdraw")
def withdraw_consent(user=Depends(get_current_user),db:Database=Depends(get_db)):
    now=datetime.now(timezone.utc); db.consent_records.update_many({"user_id":user["id"],"withdrawn_at":None},{"$set":{"health_data":False,"ai_processing":False,"withdrawn_at":now}})
    return {"message":"Consent withdrawn"}
@router.post("/health-assessments",status_code=201)
def add_assessment(data:HealthAssessmentIn,user=Depends(require_health_consent),db:Database=Depends(get_db)):
    doc=data.model_dump(mode="json"); doc.update(user_id=user["id"],created_at=datetime.now(timezone.utc)); r=db.health_assessments.insert_one(doc); doc["id"]=str(r.inserted_id); return doc
@router.get("/health-assessments")
def list_assessments(user=Depends(require_health_consent),db:Database=Depends(get_db)):
    return [serialize(x) for x in db.health_assessments.find({"user_id":user["id"]}).sort("recorded_on",-1).limit(100)]
