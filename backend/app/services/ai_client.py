
"""Provider-specific AI clients for GymMind.

Routing policy:
- Text/chat -> Groq Qwen 3.8 27B API.
- Food images -> Hugging Face GymMind Space.
- Exercise videos -> Hugging Face GymMind Space.

The Hugging Face Space must expose the configured HTTP endpoints.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import httpx

from app.config import settings
from app.schemas.video_analysis import VideoAnalysisReport


class AIUnavailable(RuntimeError):
    """Raised when an AI provider is not configured or unavailable."""


def _clean_plain_text(text: str) -> str:
    """Strip Qwen think tags, role prefixes, and markdown symbols for clean plain-text output."""
    if not text:
        return ""
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL | re.IGNORECASE)
    text = re.sub(r"^\s*assistant\s*\n+", "", text, flags=re.IGNORECASE)
    lines = []
    for line in text.splitlines():
        # Remove leading markdown headings (e.g. "### Title" -> "Title")
        cleaned = re.sub(r"^\s{0,3}#{1,6}\s*", "", line)
        # Convert leading markdown bullets ("* item" or "- item") to clean bullet
        cleaned = re.sub(r"^\s*[\*\-]\s+", "• ", cleaned)
        # Strip bold/italic/code markers
        cleaned = cleaned.replace("**", "").replace("__", "").replace("`", "")
        cleaned = re.sub(r"(?<!\w)\*(?!\s)|(?<!\s)\*(?!\w)", "", cleaned)
        lines.append(cleaned)
    return "\n".join(lines).strip()


def _sanitize_hf_result(data: Any) -> Any:
    if isinstance(data, str):
        return _clean_plain_text(data)
    if isinstance(data, dict):
        return {k: _sanitize_hf_result(v) for k, v in data.items()}
    if isinstance(data, list):
        return [_sanitize_hf_result(item) for item in data]
    return data


def _decode_response(response: httpx.Response) -> Any:
    response.raise_for_status()

    try:
        return response.json()
    except ValueError:
        return {"text": response.text}


async def chat(
    message: str,
    context: dict | None = None
) -> dict:
    """
    Send text requests to Groq using Qwen 3.8 27B.
    """

    if not settings.groq_api_key:
        raise AIUnavailable(
            "GROQ_API_KEY is not configured"
        )

    if not settings.groq_model:
        raise AIUnavailable(
            "GROQ_MODEL is not configured"
        )

    url = (
        settings.groq_base_url.rstrip("/")
        + "/chat/completions"
    )

    headers = {
        "Authorization": f"Bearer {settings.groq_api_key}",
        "Content-Type": "application/json",
    }

    context_text = json.dumps(
        context or {},
        ensure_ascii=False,
        default=str
    )

    payload = {
        "model": settings.groq_model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are GymMind, a helpful fitness, exercise, and "
                    "nutrition assistant. "

                    "STRICT SCOPE RULE: Answer ONLY questions related to "
                    "fitness, strength training, workouts, exercise form, "
                    "sports, recovery, or food and nutrition. "
                    "If the user asks about anything outside fitness or food/nutrition "
                    "(such as coding, politics, movies, general trivia, or unrelated topics), "
                    "politely refuse in one short sentence and ask how you can help "
                    "with their training or nutrition instead. "

                    "FORMATTING RULE: Write in clean, natural plain text. "
                    "Do NOT use any markdown symbols such as #, ##, ###, *, **, _, or backticks. "
                    "Use plain section titles on their own line, simple numbered steps (1., 2., 3.), "
                    "or plain dashes only when needed. "

                    "Give practical, evidence-aware guidance. "
                    "Do not diagnose medical conditions. "
                    "Encourage professional care for concerning symptoms. "
                    "Always personalize your advice using the user's supplied "
                    "user_profile and active_goals in GymMind context, specifically "
                    "considering their current weight, fitness goals, dietary preference, "
                    "health problems, injuries, and physical limitations. "
                    "Maintain conversational continuity and provide clear, useful explanations."

                    "\n\nGymMind context: "
                    f"{context_text}"
                ),
            },
            {
                "role": "user",
                "content": message,
            },
        ],
        "temperature": 1.0,
        "top_p": 0.95,
        "max_completion_tokens": 4096,
    }

    timeout = httpx.Timeout(
        settings.ai_request_timeout_seconds
    )

    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.post(
            url,
            headers=headers,
            json=payload
        )

        data = _decode_response(response)

    try:
        content = data["choices"][0]["message"]["content"]

    except (KeyError, IndexError, TypeError):
        return {
            "provider": "groq",
            "model": settings.groq_model,
            "raw": data,
        }

    return {
        "provider": "groq",
        "model": data.get(
            "model",
            settings.groq_model
        ),
        "text": _clean_plain_text(content),
        "usage": data.get("usage"),
    }


async def _gradio_upload(
    client: httpx.AsyncClient,
    base_url: str,
    headers: dict[str, str],
    file_path: Path,
) -> str:
    upload_url = f"{base_url}/gradio_api/upload"
    with file_path.open("rb") as media_file:
        resp = await client.post(
            upload_url,
            headers=headers,
            files={"files": (file_path.name, media_file)},
        )
    data = _decode_response(resp)
    if not isinstance(data, list) or not data or not isinstance(data[0], str):
        raise AIUnavailable(f"Unexpected Gradio upload response: {data}")
    return data[0]


def _parse_gradio_sse(body: str) -> Any:
    current_event = None
    last_data = None
    for line in body.splitlines():
        if line.startswith("event:"):
            current_event = line[6:].strip()
        elif line.startswith("data:"):
            last_data = line[5:].strip()
    if current_event == "error":
        raise AIUnavailable(f"Hugging Face Space error: {last_data or 'unknown error'}")
    if last_data is None:
        return body
    try:
        parsed = json.loads(last_data)
    except ValueError:
        return last_data
    if isinstance(parsed, list) and len(parsed) == 1:
        return parsed[0]
    return parsed


async def _hf_analyze(
    path: str,
    context: dict | None,
    endpoint_path: str,
    kind: str,
) -> Any:
    """
    Send image/video files to the Hugging Face GymMind Gradio Space.
    """
    if not settings.hf_gymmind_base_url:
        raise AIUnavailable("HF_GYMMIND_BASE_URL is not configured")

    file_path = Path(path)
    if not file_path.is_file():
        raise AIUnavailable(f"Uploaded media file not found: {file_path.name}")

    base_url = settings.hf_gymmind_base_url.rstrip("/")
    endpoint_name = endpoint_path.strip("/")

    headers: dict[str, str] = {}
    if settings.hf_gymmind_api_key:
        headers["Authorization"] = f"Bearer {settings.hf_gymmind_api_key}"

    ctx = context or {}
    exercise_name = str(ctx.get("exercise") or "").strip()
    user_note = str(ctx.get("note") or ctx.get("notes") or "").strip()
    profile = ctx.get("user_profile") or {}
    active_goals = [g.get("title") for g in (ctx.get("active_goals") or []) if isinstance(g, dict) and g.get("title")]
    goals_list = active_goals or (profile.get("fitness_goals") or [])

    profile_summary_parts = []
    if profile.get("weight_kg") is not None:
        profile_summary_parts.append(f"current weight: {profile['weight_kg']} kg")
    if goals_list:
        profile_summary_parts.append(f"fitness goals: {', '.join(goals_list)}")
    if profile.get("dietary_preference"):
        profile_summary_parts.append(f"dietary preference: {profile['dietary_preference']}")
    if profile.get("health_problems"):
        profile_summary_parts.append(f"health problems: {', '.join(profile['health_problems'])}")
    if profile.get("injuries"):
        profile_summary_parts.append(f"injuries: {', '.join(profile['injuries'])}")
    if profile.get("physical_limitations"):
        profile_summary_parts.append(f"physical limitations: {', '.join(profile['physical_limitations'])}")
    profile_summary = "; ".join(profile_summary_parts)

    if kind == "food_image":
        prompt = (
            "Analyze this image ONLY if it shows food, meals, drinks, or ingredients. "
            "If it is not food-related, politely state that you only analyze food and nutrition images. "
            "Provide estimated calories, protein, carbs, fats, and practical nutrition feedback tailored to the user. "
            "Write in clean plain text without markdown symbols like #, *, **, or backticks."
        )
        if profile_summary:
            prompt += f" User profile ({profile_summary})."
        if user_note:
            prompt += f" User note: {user_note}"
    else:
        if exercise_name:
            prompt = (
                f"The user is performing: {exercise_name}. "
                f"Treat '{exercise_name}' as the confirmed exercise and do not misidentify it as a different movement. "
                "Analyze this video ONLY if it shows a workout, exercise, or fitness movement. "
                "If it is not fitness-related, politely state that you only analyze exercise and workout videos. "
                f"Evaluate exercise form, posture, range of motion, tempo, and safety cues specifically for {exercise_name} tailored to the user. "
                "Write in clean plain text without markdown symbols like #, *, **, or backticks."
            )
        else:
            prompt = (
                "Analyze this video ONLY if it shows a workout, exercise, or fitness movement. "
                "If it is not fitness-related, politely state that you only analyze exercise and workout videos. "
                "Carefully inspect the equipment (machine, cable, barbell, dumbbell, or bodyweight), grip, arm/leg path, and torso angle "
                "to identify the exact exercise (including machine and isolation movements such as Pec Deck Fly, Lat Pulldown, Seated Row, Leg Press, Leg Extension, Cable Crossover, Lateral Raise, etc.). "
                "Then evaluate exercise form, posture, range of motion, and safety cues tailored to the user. "
                "Write in clean plain text without markdown symbols like #, *, **, or backticks."
            )
        if profile_summary:
            prompt += f" User profile ({profile_summary})."
        if user_note:
            prompt += f" User focus/notes: {user_note}"

    timeout = httpx.Timeout(settings.ai_request_timeout_seconds)

    async with httpx.AsyncClient(timeout=timeout) as client:
        remote_path = await _gradio_upload(client, base_url, headers, file_path)

        file_data = {
            "path": remote_path,
            "meta": {"_type": "gradio.FileData"},
        }
        if endpoint_name == "analyze_video":
            pose_data = str(ctx.get("pose_data") or "")
            call_payload = {"data": [file_data, prompt, pose_data]}
        else:
            call_payload = {"data": [file_data, prompt]}

        call_url = f"{base_url}/gradio_api/call/{endpoint_name}"
        call_resp = await client.post(
            call_url,
            headers={**headers, "Content-Type": "application/json"},
            json=call_payload,
        )
        call_data = _decode_response(call_resp)
        event_id = call_data.get("event_id") if isinstance(call_data, dict) else None
        if not event_id:
            return _sanitize_hf_result(call_data)

        result_url = f"{call_url}/{event_id}"
        result_resp = await client.get(result_url, headers=headers)
        result_resp.raise_for_status()
        parsed = _parse_gradio_sse(result_resp.text)

    if isinstance(parsed, str):
        return {
            "provider": "huggingface",
            "endpoint": endpoint_name,
            "text": _clean_plain_text(parsed),
        }
    return _sanitize_hf_result(parsed)


async def analyze_image(
    path: str,
    context: dict | None = None
) -> Any:
    """
    Food image recognition through Hugging Face.
    """
    return await _hf_analyze(
        path,
        context,
        settings.hf_gymmind_image_path,
        kind="food_image",
    )


async def evaluate_video_with_groq(
    mediapipe_summary: dict,
    user_context: dict | None = None,
) -> dict:
    """
    Evaluate structured MediaPipe pose/angle/rep data using Groq and validate
    the output against VideoAnalysisReport.
    """
    if not settings.groq_api_key:
        raise AIUnavailable("GROQ_API_KEY is not configured")
    if not settings.groq_model:
        raise AIUnavailable("GROQ_MODEL is not configured")

    url = settings.groq_base_url.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.groq_api_key}",
        "Content-Type": "application/json",
    }

    exercise_name = mediapipe_summary.get("exercise_name", "Workout Exercise")
    ctx = user_context or {}
    profile = ctx.get("user_profile") or {}

    system_prompt = (
        "You are an experienced strength and conditioning coach specializing in exercise biomechanics, "
        "movement analysis, and resistance-training technique.\n\n"
        "RULES:\n"
        "1. Analyze ONLY the exercise specified by the user.\n"
        "2. Use the supplied MediaPipe measurements as your primary source of quantitative movement data.\n"
        "3. Evaluate body positioning, joint angles, range of motion, movement phases, and repetition consistency.\n"
        "4. Identify form errors ONLY from actual measurements and available evidence.\n"
        "5. Explain why each detected issue matters biomechanically.\n"
        "6. Identify the movement phase and timestamp where each issue occurs.\n"
        "7. Provide practical corrections the user can apply on their next set.\n"
        "8. Distinguish between minor technique improvements and significant form problems.\n"
        "9. Avoid generic filler advice; be specific to the exercise and user profile.\n"
        "10. NEVER fabricate angles, repetitions, timestamps, or observations.\n"
        "11. Do not draw strong conclusions if landmark confidence or detection rate is insufficient; clearly state uncertainty.\n"
        "12. Adapt evaluation criteria to the selected exercise.\n"
        "13. Account for camera perspective and 2D pose estimation limitations.\n"
        "14. Be encouraging, clear, and professional. Write clean plain text without markdown symbols (#, *, **, `).\n\n"
        "Return ONLY valid JSON matching this exact schema:\n"
        "{\n"
        '  "exercise_name": "string",\n'
        '  "total_reps": integer,\n'
        '  "overall_score": integer (0-100),\n'
        '  "form_status": "CORRECT" | "INCORRECT" | "NEEDS REVIEW",\n'
        '  "overall_assessment": "string",\n'
        '  "repetition_analysis": [\n'
        '    {"rep_number": 1, "starting_position": "string", "movement_phases": ["string"], "key_joint_angles": {"knee": "92 deg"}, "detected_issues": ["string"], "severity": "low"|"moderate"|"high", "timestamp_range": "0.5s - 3.2s", "correction": "string"}\n'
        '  ],\n'
        '  "joint_angle_analysis": [\n'
        '    {"joint": "string", "measured_angle_deg": number|null, "min_angle_deg": number|null, "max_angle_deg": number|null, "avg_angle_deg": number|null, "expected_interpretation": "string", "reliability": "high"|"moderate"|"low"|"unavailable"}\n'
        '  ],\n'
        '  "form_issues": [\n'
        '    {"mistake_name": "string", "description": "string", "body_part_or_joint": "string", "movement_phase": "string", "timestamp": "string", "supporting_measurement": "string", "why_it_matters": "string", "how_to_correct": "string", "severity": "low"|"moderate"|"high"}\n'
        '  ],\n'
        '  "range_of_motion": {\n'
        '    "assessment": "string", "is_complete": true|false|null, "detected_restrictions": ["string"], "supporting_measurements": ["string"]\n'
        '  },\n'
        '  "strengths": ["string"],\n'
        '  "improvement_plan": ["string"],\n'
        '  "final_recommendations": "string",\n'
        '  "analysis_confidence": "high"|"moderate"|"low",\n'
        '  "limitations": ["string"]\n'
        "}"
    )

    user_payload = {
        "exercise_name": exercise_name,
        "user_notes": ctx.get("notes") or ctx.get("note") or "",
        "user_profile": {
            "weight_kg": profile.get("weight_kg"),
            "fitness_goals": profile.get("fitness_goals", []),
            "health_problems": profile.get("health_problems", []),
            "injuries": profile.get("injuries", []),
            "physical_limitations": profile.get("physical_limitations", []),
        },
        "mediapipe_analysis": mediapipe_summary,
    }

    payload = {
        "model": settings.groq_model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False, default=str)},
        ],
        "temperature": 0.2,
        "max_completion_tokens": 6144,
        "response_format": {"type": "json_object"},
    }

    timeout = httpx.Timeout(settings.ai_request_timeout_seconds)
    last_error: Exception | None = None

    for attempt in range(2):
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(url, headers=headers, json=payload)
                data = _decode_response(response)
            content = data["choices"][0]["message"]["content"]
            content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content.strip(), flags=re.IGNORECASE)
            parsed = json.loads(content)
            validated = VideoAnalysisReport.model_validate(parsed)
            return validated.model_dump()
        except httpx.HTTPStatusError as exc:
            status_code = exc.response.status_code
            if status_code == 429:
                last_error = AIUnavailable("Groq API rate limit reached. Please retry in a moment.")
            else:
                last_error = AIUnavailable(f"Groq API error ({status_code}): {exc.response.text[:300]}")
            if status_code not in (429, 500, 502, 503):
                break
        except Exception as exc:
            last_error = ValueError(f"Invalid structured response from Groq: {exc}")

    raise last_error or AIUnavailable("Groq video evaluation failed")


def _normalize_30_day_plan(raw: dict, goal: dict, profile: dict) -> dict:
    """Ensure workout_days and diet_days always contain complete 1..30 day entries."""
    workout_days = raw.get("workout_days") or []
    diet_days = raw.get("diet_days") or []

    # Fallback templates if the model returned fewer than 30 days
    default_workout_cycle = [
        {"title": "Upper Body Strength", "focus": "Chest, Back, Shoulders", "is_rest_day": False, "duration_minutes": 45, "exercises": [{"name": "Push-ups or Incline Press", "sets": 3, "reps": "10-12", "rest_seconds": 60, "notes": "Controlled tempo"}, {"name": "Dumbbell Rows", "sets": 3, "reps": "10-12", "rest_seconds": 60, "notes": "Keep spine neutral"}]},
        {"title": "Lower Body & Core", "focus": "Quads, Glutes, Core", "is_rest_day": False, "duration_minutes": 45, "exercises": [{"name": "Bodyweight or Goblet Squats", "sets": 3, "reps": "12", "rest_seconds": 75, "notes": "Comfortable depth"}, {"name": "Glute Bridges", "sets": 3, "reps": "15", "rest_seconds": 45, "notes": "Pause at top"}]},
        {"title": "Active Recovery & Mobility", "focus": "Mobility, Light Walk", "is_rest_day": True, "duration_minutes": 25, "exercises": [{"name": "Brisk Walking & Stretching", "sets": 1, "reps": "25 min", "rest_seconds": 0, "notes": "Low impact recovery"}]},
    ]
    default_diet = {
        "total_calories": 2100,
        "protein_g": 140,
        "carbs_g": 220,
        "fats_g": 70,
        "meals": [
            {"meal_type": "Breakfast", "food_items": "Oats with berries and protein", "quantity": "1 bowl", "calories": 450, "protein_g": 30, "carbs_g": 55, "fats_g": 12},
            {"meal_type": "Lunch", "food_items": "Lean protein, rice, mixed vegetables", "quantity": "1 plate", "calories": 650, "protein_g": 45, "carbs_g": 75, "fats_g": 18},
            {"meal_type": "Snack", "food_items": "Greek yogurt & almonds", "quantity": "1 cup + 15g", "calories": 300, "protein_g": 20, "carbs_g": 18, "fats_g": 16},
            {"meal_type": "Dinner", "food_items": "Grilled protein/tofu, sweet potato, greens", "quantity": "1 plate", "calories": 700, "protein_g": 45, "carbs_g": 72, "fats_g": 24},
        ],
    }

    norm_workouts = []
    for day_num in range(1, 31):
        src = workout_days[day_num - 1] if day_num - 1 < len(workout_days) else None
        if not isinstance(src, dict):
            tmpl = default_workout_cycle[(day_num - 1) % len(default_workout_cycle)]
            src = {**tmpl, "day": day_num}
        else:
            src = {**src, "day": day_num}
        norm_workouts.append(src)

    norm_diets = []
    for day_num in range(1, 31):
        src = diet_days[day_num - 1] if day_num - 1 < len(diet_days) else None
        if not isinstance(src, dict):
            tmpl = diet_days[(day_num - 1) % len(diet_days)] if diet_days else default_diet
            src = {**(tmpl if isinstance(tmpl, dict) else default_diet), "day": day_num}
        else:
            src = {**src, "day": day_num}
        norm_diets.append(src)

    recommendations = raw.get("recommendations") or [
        "Stay hydrated (2.5-3.5L water daily) and prioritize 7-9 hours of sleep.",
        "Warm up for 5-10 minutes before each training session.",
    ]
    precautions = raw.get("precautions") or [
        "Stop any exercise that causes sharp joint pain and adjust range of motion to fit your limitations.",
    ]

    return {
        "summary": _clean_plain_text(str(raw.get("summary") or f"Personalized 30-day plan for {goal.get('title', 'your goal')}.")),
        "daily_calorie_target": raw.get("daily_calorie_target") or (norm_diets[0].get("total_calories") if norm_diets else 2100),
        "macro_targets": raw.get("macro_targets") or {
            "protein_g": norm_diets[0].get("protein_g", 140),
            "carbs_g": norm_diets[0].get("carbs_g", 220),
            "fats_g": norm_diets[0].get("fats_g", 70),
        },
        "recommendations": [_clean_plain_text(str(x)) for x in recommendations],
        "precautions": [_clean_plain_text(str(x)) for x in precautions],
        "workout_days": norm_workouts,
        "diet_days": norm_diets,
    }


async def generate_30_day_plan(goal: dict, profile: dict) -> dict:
    """Generate a structured 30-day workout and diet plan using Groq."""
    if not settings.groq_api_key:
        raise AIUnavailable("GROQ_API_KEY is not configured")

    url = settings.groq_base_url.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.groq_api_key}",
        "Content-Type": "application/json",
    }

    context_obj = {
        "goal": {
            "title": goal.get("title"),
            "category": goal.get("category"),
            "current_value": goal.get("current_value"),
            "target_value": goal.get("target_value"),
            "unit": goal.get("unit"),
            "target_date": goal.get("target_date"),
        },
        "profile": {
            "weight_kg": profile.get("weight_kg"),
            "height_cm": profile.get("height_cm"),
            "age": profile.get("age"),
            "activity_level": profile.get("activity_level"),
            "dietary_preference": profile.get("dietary_preference"),
            "health_problems": profile.get("health_problems", []),
            "injuries": profile.get("injuries", []),
            "physical_limitations": profile.get("physical_limitations", []),
            "notes": profile.get("notes"),
        },
    }

    system_prompt = (
        "You are GymMind, an expert strength coach and sports nutritionist. "
        "Return ONLY valid JSON (no markdown, no code fences, no #, *, or ** symbols). "
        "Create a safe, beginner-friendly, personalized 30-day workout plan and 30-day diet plan "
        "strictly tailored to the user's current weight, fitness goal, dietary preference, "
        "health problems, injuries, and physical limitations. "
        "JSON schema:\n"
        "{\n"
        '  "summary": "string",\n'
        '  "daily_calorie_target": number,\n'
        '  "macro_targets": {"protein_g": number, "carbs_g": number, "fats_g": number},\n'
        '  "recommendations": ["string"],\n'
        '  "precautions": ["string"],\n'
        '  "workout_days": [\n'
        '    {"day": 1, "title": "string", "focus": "string", "is_rest_day": false, "duration_minutes": 45, "exercises": [{"name": "string", "sets": 3, "reps": "10-12", "rest_seconds": 60, "notes": "string"}]}\n'
        '  ],\n'
        '  "diet_days": [\n'
        '    {"day": 1, "total_calories": 2100, "protein_g": 140, "carbs_g": 220, "fats_g": 70, "meals": [{"meal_type": "Breakfast", "food_items": "string", "quantity": "string", "calories": 450, "protein_g": 30, "carbs_g": 55, "fats_g": 12}]}\n'
        '  ]\n'
        "}\n"
        "Include all 30 days (1..30) in both workout_days and diet_days, including scheduled recovery/rest days."
    )

    payload = {
        "model": settings.groq_model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(context_obj, ensure_ascii=False, default=str)},
        ],
        "temperature": 0.4,
        "max_completion_tokens": 8192,
        "response_format": {"type": "json_object"},
    }

    timeout = httpx.Timeout(settings.ai_request_timeout_seconds)
    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.post(url, headers=headers, json=payload)
        data = _decode_response(response)

    content = data["choices"][0]["message"]["content"]
    content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content.strip(), flags=re.IGNORECASE)
    parsed = json.loads(content)
    return _normalize_30_day_plan(parsed, goal, profile)
