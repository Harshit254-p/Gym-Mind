import asyncio
import logging
from datetime import datetime, timezone
from pathlib import Path
from app.database.mongodb import get_db
from app.services import ai_client, video_analyzer

log = logging.getLogger(__name__)


def _update_job_progress(db, jid: str, stage_idx: int, stage_label: str, live_metrics: dict | None = None) -> None:
    update: dict = {
        "stage_index": stage_idx,
        "total_stages": 10,
        "stage": stage_label,
    }
    if live_metrics is not None:
        update["live_metrics"] = live_metrics
    db.ai_jobs.update_one({"job_id": jid}, {"$set": update})


async def process_job(job: dict) -> None:
    db = get_db()
    jid = job["job_id"]
    db.ai_jobs.update_one(
        {"job_id": jid},
        {
            "$set": {
                "status": "processing",
                "started_at": datetime.now(timezone.utc),
                "stage_index": 1,
                "total_stages": 10,
                "stage": "Video upload and validation",
            }
        },
    )
    try:
        kind = job["kind"]
        payload = job.get("payload", {})
        if kind == "chat":
            result = await ai_client.chat(payload["message"], payload.get("context"))
        elif kind == "food_image":
            result = await ai_client.analyze_image(payload["file_path"], payload.get("context"))
        elif kind == "exercise_video":
            input_path = Path(payload["file_path"])
            ctx = payload.get("context") or {}
            exercise_name = str(ctx.get("exercise") or "").strip()
            if not exercise_name:
                raise ValueError("Exercise name is required for video analysis")

            processed_path = input_path.with_name(f"{input_path.stem}_processed.mp4")

            def on_progress(stage_idx: int, stage_label: str, live_metrics: dict) -> None:
                _update_job_progress(db, jid, stage_idx, stage_label, live_metrics)

            mp_summary = await asyncio.to_thread(
                video_analyzer.process_workout_video,
                str(input_path),
                str(processed_path),
                exercise_name,
                on_progress,
            )

            _update_job_progress(
                db,
                jid,
                8,
                "Sending data to Groq",
                {
                    "exercise_name": exercise_name,
                    "reps": mp_summary.get("total_reps_detected", 0),
                    "confidence_pct": int(round(mp_summary.get("pose_reliability", {}).get("avg_landmark_confidence", 0) * 100)),
                },
            )
            _update_job_progress(db, jid, 9, "Generating AI exercise feedback")

            groq_report = await ai_client.evaluate_video_with_groq(mp_summary, ctx)

            _update_job_progress(db, jid, 10, "Generating the final report")

            result = {
                "provider": "mediapipe+opencv+groq",
                "exercise_name": exercise_name,
                "report": groq_report,
                "mediapipe_summary": mp_summary,
                "processed_video_path": str(processed_path),
                "processed_video_url": f"/api/v1/ai/jobs/{jid}/processed-video",
            }

            db.video_analyses.insert_one({
                "job_id": jid,
                "user_id": job["user_id"],
                "exercise_name": exercise_name,
                "report": groq_report,
                "mediapipe_summary": mp_summary,
                "processed_video_path": str(processed_path),
                "created_at": datetime.now(timezone.utc),
            })
        else:
            raise ValueError("Unsupported AI job type")

        now = datetime.now(timezone.utc)
        db.ai_jobs.update_one(
            {"job_id": jid},
            {"$set": {"status": "completed", "result": result, "completed_at": now}},
        )
        if kind == "chat":
            db.conversations.update_one(
                {"_id": job["conversation_object_id"]},
                {
                    "$push": {"messages": {"$each": [{"role": "assistant", "content": result, "created_at": now}]}},
                    "$set": {"updated_at": now},
                },
            )
    except Exception as exc:
        log.exception("AI job %s failed", jid)
        db.ai_jobs.update_one(
            {"job_id": jid},
            {
                "$set": {
                    "status": "failed",
                    "error": str(exc)[:1000],
                    "completed_at": datetime.now(timezone.utc),
                }
            },
        )


async def worker_loop(stop: asyncio.Event):
    while not stop.is_set():
        try:
            db = get_db()
            job = db.ai_jobs.find_one_and_update(
                {"status": "queued"},
                {"$set": {"status": "claimed", "claimed_at": datetime.now(timezone.utc)}},
                sort=[("created_at", 1)],
            )
            if job:
                await process_job(job)
            else:
                await asyncio.sleep(2)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("AI worker loop error")
            await asyncio.sleep(3)
