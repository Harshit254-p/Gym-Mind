# GymMind — Complete Backend (8-phase implementation)

FastAPI + MongoDB backend for GymMind. Includes account/profile management, explicit health-data consent, multiple goals, progress/workout/nutrition tracking, a persistent MongoDB-backed AI job queue, Grok + Hugging Face Qwen API integration, analytics, tests and deployment files.

## AI provider routing
The backend routes requests to two providers:
- **Grok (xAI):** all text chat and text-based fitness/nutrition/planning requests. Configure `GROK_BASE_URL`, `GROK_API_KEY`, and `GROK_MODEL`.
- **Hugging Face GymMind Space (Qwen3.5-4B):** food-image and exercise-video analysis. Configure `HF_GYMMIND_BASE_URL`, `HF_GYMMIND_API_KEY`, `HF_GYMMIND_IMAGE_PATH`, and `HF_GYMMIND_VIDEO_PATH`.

The Hugging Face adapter currently sends multipart HTTP requests with a media field named `file` and a JSON context field named `context`. The defaults `/analyze_image` and `/analyze_video` are configurable, but they must match actual HTTP routes exposed by your Space. A Gradio Space does not automatically guarantee those custom REST routes; if your Space only exposes Gradio's generated `/gradio_api/call/...` endpoints, the adapter must be mapped to the Space's actual API contract. That contract was not available when this ZIP was prepared, so live HF image/video calls cannot honestly be marked verified.

The ZIP contains a `.env` starter file and `.env.example`. Replace the placeholder API keys and set your MongoDB URI and a newly generated JWT secret before running. Never commit `.env`.

## Requirements
- Python 3.11 recommended
- MongoDB Atlas or local MongoDB
- Your GymMind Qwen Space/API URL (only for AI features)

## Windows PowerShell setup
```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env: MONGODB_URI, JWT_SECRET_KEY, GROK_API_KEY, HF_GYMMIND_API_KEY
uvicorn app.main:app --reload
```
Open `http://127.0.0.1:8000/docs`; health check is `/health`.

## Phases included
1. Foundation: settings, validation, MongoDB lifecycle/indexes, health endpoint, error handling.
2. Authentication and profiles: Argon2, JWT bearer tokens, registration/login/me, profile read/update.
3. Health data and consent: explicit consent record, health assessment endpoints, scoped access.
4. Goals: multiple concurrent goals, update/complete/archive.
5. Tracking: weight/body measurements, strength/PRs, endurance, workouts, nutrition, setbacks, achievements, weekly reviews.
6. AI: conversations/chat routed to Grok; food-image and exercise-video analysis routed to the Hugging Face GymMind Qwen Space; persistent queued jobs and status endpoints.
7. Analytics: dashboard summaries and AI recommendations/history.
8. Quality/deployment: tests, Dockerfile, compose, env example, rate limiting, upload limits, docs.

## API overview
All `/api/v1` routes except register/login are bearer-token protected.
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- `GET|PUT /api/v1/profile`
- `POST /api/v1/consent`, `GET /api/v1/consent`
- `GET|POST /api/v1/health-assessments`
- `GET|POST /api/v1/goals`, `GET|PATCH|DELETE /api/v1/goals/{goal_id}`
- `POST|GET /api/v1/tracking/{weight|strength|endurance|workouts|nutrition|setbacks|achievements|weekly-reviews}`
- `POST /api/v1/ai/chat`, `POST /api/v1/ai/food-image`, `POST /api/v1/ai/exercise-video`
- `GET /api/v1/ai/jobs/{job_id}`, `GET /api/v1/ai/conversations`, `GET /api/v1/ai/recommendations`
- `GET /api/v1/analytics/dashboard`

## Data and security notes
- User-owned records are filtered by authenticated `user_id`; clients cannot choose another user's owner ID.
- Health-related data is only accepted after explicit health-data consent. Consent can be withdrawn; withdrawal prevents further health-data writes through these endpoints.
- Set `COOKIE_SECURE=true` behind HTTPS if you later add cookie auth. Current auth uses bearer JWT.
- Do not commit `.env`, database credentials, API tokens, uploaded user media, or production logs.
- This is a strong deployable application baseline, not a substitute for security review, backup/retention policy, legal review, or load testing before public launch.

## AI queue behavior
AI submissions create durable `ai_jobs` documents. A worker in the API process claims pending jobs and writes result/error/status. For multi-instance production, run exactly one worker process per queue partition or replace this lightweight worker with a dedicated worker service; configure `AI_WORKER_CONCURRENCY`. Uploads are saved under `UPLOAD_DIR` and should be moved to persistent object storage before ephemeral hosting.
