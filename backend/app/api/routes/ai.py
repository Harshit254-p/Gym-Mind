import uuid, shutil
from datetime import datetime, timezone
from pathlib import Path
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Header, Query
from fastapi.responses import FileResponse
from pymongo.database import Database
from app.database.mongodb import get_db
from app.config import settings
from app.core.dependencies import get_current_user, require_health_consent
from app.core.security import decode_access_token
from app.schemas.domain import ChatIn, RecommendationIn
from app.services.serializers import serialize
from app.services import video_analyzer
router=APIRouter(prefix="/ai",tags=["AI"])

def _build_user_ai_context(db:Database, user_id:str) -> dict:
    profile = db.user_profiles.find_one({"user_id":user_id},{"_id":0}) or {}
    goals = [
        {
            "title": g.get("title"),
            "category": g.get("category"),
            "target_value": g.get("target_value"),
            "current_value": g.get("current_value"),
            "unit": g.get("unit"),
            "priority": g.get("priority"),
        }
        for g in db.user_goals.find({"user_id":user_id,"status":"active"}).sort("priority",1).limit(20)
    ]
    latest_assessment = db.health_assessments.find_one(
        {"user_id":user_id}, {"_id":0}, sort=[("recorded_on",-1)]
    )
    return {
        "user_id": user_id,
        "user_profile": {
            "age": profile.get("age"),
            "height_cm": profile.get("height_cm"),
            "weight_kg": profile.get("weight_kg"),
            "activity_level": profile.get("activity_level"),
            "dietary_preference": profile.get("dietary_preference"),
            "units": profile.get("units"),
            "fitness_goals": profile.get("fitness_goals", []),
            "health_problems": profile.get("health_problems", []),
            "injuries": profile.get("injuries", []),
            "physical_limitations": profile.get("physical_limitations", []),
            "notes": profile.get("notes"),
        },
        "active_goals": goals,
        "latest_health_assessment": latest_assessment,
    }

def create_job(db,user,kind,payload,conversation_id=None):
    jid=str(uuid.uuid4()); now=datetime.now(timezone.utc); conv_oid=None
    if kind=="chat":
        if conversation_id and ObjectId.is_valid(conversation_id):
            conv=db.conversations.find_one({"_id":ObjectId(conversation_id),"user_id":user["id"]})
            if not conv: raise HTTPException(404,"Conversation not found")
            conv_oid=conv["_id"]
        else:
            r=db.conversations.insert_one({"user_id":user["id"],"messages":[],"created_at":now,"updated_at":now}); conv_oid=r.inserted_id
        db.conversations.update_one({"_id":conv_oid},{"$push":{"messages":{"role":"user","content":payload["message"],"created_at":now}},"$set":{"updated_at":now}})
    doc={"job_id":jid,"user_id":user["id"],"kind":kind,"payload":payload,"status":"queued","created_at":now,"conversation_object_id":conv_oid}
    db.ai_jobs.insert_one(doc); return {"job_id":jid,"status":"queued","conversation_id":str(conv_oid) if conv_oid else None}
@router.post("/chat",status_code=202)
def chat(data:ChatIn,user=Depends(get_current_user),db:Database=Depends(get_db)):
    ctx=_build_user_ai_context(db, user["id"])
    return create_job(db,user,"chat",{"message":data.message,"context":ctx},data.conversation_id)
async def save_upload(upload:UploadFile):
    if not upload.filename: raise HTTPException(400,"Filename required")
    ext=Path(upload.filename).suffix.lower(); allowed={".jpg",".jpeg",".png",".webp"} if upload.content_type and upload.content_type.startswith("image/") else {".mp4",".mov",".webm",".m4v"}
    if ext not in allowed: raise HTTPException(400,"Unsupported file type")
    dest=Path(settings.upload_dir)/f"{uuid.uuid4().hex}{ext}"; size=0
    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open("wb") as f:
        while chunk:=await upload.read(1024*1024):
            size+=len(chunk)
            if size>settings.max_upload_mb*1024*1024: dest.unlink(missing_ok=True); raise HTTPException(413,"Upload too large")
            f.write(chunk)
    return str(dest)
@router.post("/food-image",status_code=202)
async def food_image(file:UploadFile=File(...),context:str=Form("{}"),user=Depends(require_health_consent),db:Database=Depends(get_db)):
    import json
    path=await save_upload(file)
    try: ctx=json.loads(context)
    except ValueError: Path(path).unlink(missing_ok=True); raise HTTPException(400,"context must be valid JSON")
    merged_ctx={**_build_user_ai_context(db, user["id"]), **(ctx if isinstance(ctx, dict) else {})}
    return create_job(db,user,"food_image",{"file_path":path,"context":merged_ctx})
@router.get("/exercises")
def list_exercises():
    return {"categories": video_analyzer.EXERCISE_CATALOG}

@router.post("/exercise-video",status_code=202)
async def exercise_video(file:UploadFile=File(...),context:str=Form("{}"),exercise:str=Form(""),user=Depends(require_health_consent),db:Database=Depends(get_db)):
    import json
    path=await save_upload(file)
    try: ctx=json.loads(context)
    except ValueError: Path(path).unlink(missing_ok=True); raise HTTPException(400,"context must be valid JSON")
    if not isinstance(ctx, dict):
        Path(path).unlink(missing_ok=True)
        raise HTTPException(400,"context must be a JSON object")
    ex_name = str(exercise or ctx.get("exercise") or "").strip()
    if not ex_name:
        Path(path).unlink(missing_ok=True)
        raise HTTPException(400,"Exercise name is required before starting video analysis")
    ctx["exercise"] = ex_name
    merged_ctx={**_build_user_ai_context(db, user["id"]), **ctx}
    return create_job(db,user,"exercise_video",{"file_path":path,"context":merged_ctx})

@router.get("/jobs/{job_id}")
def job_status(job_id:str,user=Depends(get_current_user),db:Database=Depends(get_db)):
    job=db.ai_jobs.find_one({"job_id":job_id,"user_id":user["id"]})
    if not job: raise HTTPException(404,"Job not found")
    return {k:job.get(k) for k in ["job_id","kind","status","stage","stage_index","total_stages","live_metrics","result","error","created_at","started_at","completed_at"]}

@router.get("/jobs/{job_id}/processed-video")
def get_processed_video(
    job_id: str,
    token: str | None = Query(None),
    authorization: str | None = Header(None),
    db: Database = Depends(get_db),
):
    raw_token = token
    if not raw_token and authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization.split(" ", 1)[1].strip()
    if not raw_token:
        raise HTTPException(401, "Authentication required")
    try:
        payload = decode_access_token(raw_token)
        user_id = payload.get("sub")
        if not user_id or not ObjectId.is_valid(user_id):
            raise ValueError("Invalid subject")
    except ValueError:
        raise HTTPException(401, "Invalid or expired token")

    job = db.ai_jobs.find_one({"job_id": job_id, "user_id": user_id})
    if not job:
        raise HTTPException(404, "Job not found")
    res = job.get("result") or {}
    vpath = res.get("processed_video_path")
    if not vpath or not Path(vpath).is_file():
        raise HTTPException(404, "Processed video not found")
    ex = str(res.get("exercise_name") or "workout").lower().replace(" ", "-")
    return FileResponse(
        path=vpath,
        media_type="video/mp4",
        filename=f"gymmind-{ex}-analyzed.mp4",
    )

@router.get("/video-analyses")
def list_video_analyses(user=Depends(get_current_user),db:Database=Depends(get_db)):
    return [serialize(x) for x in db.video_analyses.find({"user_id":user["id"]}).sort("created_at",-1).limit(20)]
@router.get("/conversations")
def conversations(user=Depends(get_current_user),db:Database=Depends(get_db)):
    return [serialize(x) for x in db.conversations.find({"user_id":user["id"]}).sort("updated_at",-1).limit(50)]
@router.post("/recommendations",status_code=201)
def save_recommendation(data:RecommendationIn,user=Depends(get_current_user),db:Database=Depends(get_db)):
    d=data.model_dump(mode="json"); d.update(user_id=user["id"],created_at=datetime.now(timezone.utc)); r=db.ai_recommendations.insert_one(d); d["id"]=str(r.inserted_id); return d
@router.get("/recommendations")
def recommendations(user=Depends(get_current_user),db:Database=Depends(get_db)):
    return [serialize(x) for x in db.ai_recommendations.find({"user_id":user["id"]}).sort("created_at",-1).limit(100)]
