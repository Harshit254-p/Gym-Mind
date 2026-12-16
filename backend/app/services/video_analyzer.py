"""MediaPipe Pose Landmarker + OpenCV workout video analysis pipeline."""

from __future__ import annotations

import gc
import logging
import math
import subprocess
from pathlib import Path
from typing import Any, Callable

import cv2
import httpx
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision

log = logging.getLogger(__name__)

MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "pose_landmarker_lite.task"
MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/"
    "pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"
)

VISIBILITY_THRESHOLD = 0.50

# Standard 33-landmark MediaPipe Pose connections
POSE_CONNECTIONS: list[tuple[int, int]] = [
    (0, 1), (1, 2), (2, 3), (3, 7),
    (0, 4), (4, 5), (5, 6), (6, 8),
    (9, 10),
    (11, 12), (11, 13), (13, 15), (15, 17), (15, 19), (15, 21), (17, 19),
    (12, 14), (14, 16), (16, 18), (16, 20), (16, 22), (18, 20),
    (11, 23), (12, 24), (23, 24),
    (23, 25), (25, 27), (27, 29), (27, 31), (29, 31),
    (24, 26), (26, 28), (28, 30), (28, 32), (30, 32),
]

# Categorized Exercise Catalog
EXERCISE_CATALOG: list[dict[str, Any]] = [
    {
        "category": "Chest & Push",
        "exercises": [
            "Pec Deck Fly",
            "Barbell Bench Press",
            "Incline Dumbbell Press",
            "Chest Press Machine",
            "Cable Crossover",
            "Dumbbell Fly",
            "Push-Up",
            "Dips",
        ],
    },
    {
        "category": "Back & Pull",
        "exercises": [
            "Lat Pulldown",
            "Pull-Up",
            "Barbell Row",
            "Seated Cable Row",
            "Single-Arm Dumbbell Row",
            "T-Bar Row",
            "Face Pull",
            "Straight-Arm Pulldown",
        ],
    },
    {
        "category": "Legs & Glutes",
        "exercises": [
            "Barbell Back Squat",
            "Front Squat",
            "Goblet Squat",
            "Hack Squat",
            "Leg Press",
            "Bulgarian Split Squat",
            "Walking Lunges",
            "Leg Extension",
            "Seated Leg Curl",
            "Lying Leg Curl",
            "Conventional Deadlift",
            "Romanian Deadlift",
            "Hip Thrust",
            "Standing Calf Raise",
        ],
    },
    {
        "category": "Shoulders",
        "exercises": [
            "Overhead Press",
            "Dumbbell Shoulder Press",
            "Lateral Raise",
            "Cable Lateral Raise",
            "Rear Delt Fly",
            "Upright Row",
        ],
    },
    {
        "category": "Arms & Core",
        "exercises": [
            "Barbell Bicep Curl",
            "Dumbbell Hammer Curl",
            "Preacher Curl",
            "Tricep Rope Pushdown",
            "Overhead Tricep Extension",
            "Skull Crusher",
            "Hanging Leg Raise",
            "Cable Crunch",
            "Plank",
        ],
    },
]

# Exercise-specific biomechanical rules
# direction="flex_down": starts extended (high angle >= start_thresh), bends to bottom (<= target_thresh), returns >= start_thresh
# direction="flex_up": starts extended/neutral (low angle <= start_thresh), raises/extends to peak (>= target_thresh), returns <= start_thresh
EXERCISE_RULES: dict[str, dict[str, Any]] = {
    "squat": {
        "supported": True,
        "primary_joint": "knee",
        "relevant_joints": ["knee", "hip", "ankle", "torso_lean"],
        "highlight_landmarks": [23, 24, 25, 26, 27, 28, 11, 12],
        "direction": "flex_down",
        "start_thresh": 155.0,
        "target_thresh": 110.0,
        "ideal_bottom_max": 100.0,
        "max_torso_lean": 48.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "lunge": {
        "supported": True,
        "primary_joint": "knee",
        "relevant_joints": ["knee", "hip", "ankle", "torso_lean"],
        "highlight_landmarks": [23, 24, 25, 26, 27, 28],
        "direction": "flex_down",
        "start_thresh": 155.0,
        "target_thresh": 110.0,
        "ideal_bottom_max": 102.0,
        "max_torso_lean": 38.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "leg_press": {
        "supported": True,
        "primary_joint": "knee",
        "relevant_joints": ["knee", "hip", "ankle"],
        "highlight_landmarks": [23, 24, 25, 26, 27, 28],
        "direction": "flex_down",
        "start_thresh": 155.0,
        "target_thresh": 105.0,
        "ideal_bottom_max": 95.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "deadlift": {
        "supported": True,
        "primary_joint": "hip",
        "relevant_joints": ["hip", "knee", "torso_lean"],
        "highlight_landmarks": [11, 12, 23, 24, 25, 26],
        "direction": "flex_down",
        "start_thresh": 158.0,
        "target_thresh": 118.0,
        "ideal_bottom_max": 110.0,
        "max_torso_lean": 65.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "hip_thrust": {
        "supported": True,
        "primary_joint": "hip",
        "relevant_joints": ["hip", "knee"],
        "highlight_landmarks": [11, 12, 23, 24, 25, 26],
        "direction": "flex_up",
        "start_thresh": 125.0,
        "target_thresh": 165.0,
        "ideal_peak_min": 168.0,
        "phase_labels": ("DOWN", "UP"),
    },
    "pushup": {
        "supported": True,
        "primary_joint": "elbow",
        "relevant_joints": ["elbow", "shoulder", "hip"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16, 23, 24],
        "direction": "flex_down",
        "start_thresh": 155.0,
        "target_thresh": 105.0,
        "ideal_bottom_max": 95.0,
        "min_hip_alignment": 150.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "bench_press": {
        "supported": True,
        "primary_joint": "elbow",
        "relevant_joints": ["elbow", "shoulder"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16],
        "direction": "flex_down",
        "start_thresh": 155.0,
        "target_thresh": 105.0,
        "ideal_bottom_max": 95.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "overhead_press": {
        "supported": True,
        "primary_joint": "elbow",
        "relevant_joints": ["elbow", "shoulder", "torso_lean"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16, 23, 24],
        "direction": "flex_up",
        "start_thresh": 95.0,
        "target_thresh": 155.0,
        "ideal_peak_min": 160.0,
        "max_torso_lean": 25.0,
        "phase_labels": ("DOWN", "UP"),
    },
    "bicep_curl": {
        "supported": True,
        "primary_joint": "elbow",
        "relevant_joints": ["elbow", "shoulder", "torso_lean"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16],
        "direction": "flex_down",
        "start_thresh": 148.0,
        "target_thresh": 65.0,
        "ideal_bottom_max": 55.0,
        "max_torso_lean": 22.0,
        "phase_labels": ("DOWN", "UP"),
    },
    "tricep_pushdown": {
        "supported": True,
        "primary_joint": "elbow",
        "relevant_joints": ["elbow", "shoulder"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16],
        "direction": "flex_up",
        "start_thresh": 95.0,
        "target_thresh": 155.0,
        "ideal_peak_min": 160.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "row": {
        "supported": True,
        "primary_joint": "elbow",
        "relevant_joints": ["elbow", "shoulder", "hip", "torso_lean"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16, 23, 24],
        "direction": "flex_down",
        "start_thresh": 150.0,
        "target_thresh": 95.0,
        "ideal_bottom_max": 85.0,
        "phase_labels": ("DOWN", "UP"),
    },
    "lat_pulldown": {
        "supported": True,
        "primary_joint": "elbow",
        "relevant_joints": ["elbow", "shoulder", "torso_lean"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16],
        "direction": "flex_down",
        "start_thresh": 150.0,
        "target_thresh": 95.0,
        "ideal_bottom_max": 85.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "lateral_raise": {
        "supported": True,
        "primary_joint": "shoulder",
        "relevant_joints": ["shoulder", "elbow", "torso_lean"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16],
        "direction": "flex_up",
        "start_thresh": 32.0,
        "target_thresh": 78.0,
        "ideal_peak_min": 82.0,
        "phase_labels": ("DOWN", "UP"),
    },
    "pec_fly": {
        "supported": True,
        "primary_joint": "shoulder",
        "relevant_joints": ["shoulder", "elbow"],
        "highlight_landmarks": [11, 12, 13, 14, 15, 16],
        "direction": "flex_down",
        "start_thresh": 75.0,
        "target_thresh": 35.0,
        "ideal_bottom_max": 30.0,
        "phase_labels": ("OPEN", "CLOSE"),
    },
    "leg_extension": {
        "supported": True,
        "primary_joint": "knee",
        "relevant_joints": ["knee", "hip"],
        "highlight_landmarks": [23, 24, 25, 26, 27, 28],
        "direction": "flex_up",
        "start_thresh": 105.0,
        "target_thresh": 160.0,
        "ideal_peak_min": 165.0,
        "phase_labels": ("DOWN", "UP"),
    },
    "leg_curl": {
        "supported": True,
        "primary_joint": "knee",
        "relevant_joints": ["knee", "hip"],
        "highlight_landmarks": [23, 24, 25, 26, 27, 28],
        "direction": "flex_down",
        "start_thresh": 150.0,
        "target_thresh": 85.0,
        "ideal_bottom_max": 75.0,
        "phase_labels": ("UP", "DOWN"),
    },
    "generic": {
        "supported": False,
        "primary_joint": "elbow",
        "relevant_joints": ["knee", "hip", "elbow", "shoulder", "ankle", "torso_lean"],
        "highlight_landmarks": [11, 12, 13, 14, 23, 24, 25, 26],
        "direction": None,
        "phase_labels": ("TRACKING", "TRACKING"),
    },
}


def resolve_exercise_rule(exercise_name: str) -> tuple[str, dict[str, Any]]:
    name = (exercise_name or "").strip().lower()
    if any(k in name for k in ("pec deck", "pec fly", "chest fly", "dumbbell fly", "cable crossover", "rear delt fly")):
        return "pec_fly", EXERCISE_RULES["pec_fly"]
    if any(k in name for k in ("squat",)):
        return "squat", EXERCISE_RULES["squat"]
    if any(k in name for k in ("lunge", "split squat")):
        return "lunge", EXERCISE_RULES["lunge"]
    if "leg press" in name:
        return "leg_press", EXERCISE_RULES["leg_press"]
    if "leg extension" in name:
        return "leg_extension", EXERCISE_RULES["leg_extension"]
    if "leg curl" in name:
        return "leg_curl", EXERCISE_RULES["leg_curl"]
    if "deadlift" in name:
        return "deadlift", EXERCISE_RULES["deadlift"]
    if "hip thrust" in name:
        return "hip_thrust", EXERCISE_RULES["hip_thrust"]
    if any(k in name for k in ("push-up", "push up", "pushup")):
        return "pushup", EXERCISE_RULES["pushup"]
    if any(k in name for k in ("bench press", "chest press", "incline dumbbell press", "dips")):
        return "bench_press", EXERCISE_RULES["bench_press"]
    if any(k in name for k in ("overhead press", "shoulder press", "military press")):
        return "overhead_press", EXERCISE_RULES["overhead_press"]
    if any(k in name for k in ("bicep", "curl")):
        return "bicep_curl", EXERCISE_RULES["bicep_curl"]
    if any(k in name for k in ("pushdown", "tricep extension", "skull crusher")):
        return "tricep_pushdown", EXERCISE_RULES["tricep_pushdown"]
    if any(k in name for k in ("lat pulldown", "pull-up", "pull up", "chin-up")):
        return "lat_pulldown", EXERCISE_RULES["lat_pulldown"]
    if any(k in name for k in ("row", "face pull")):
        return "row", EXERCISE_RULES["row"]
    if any(k in name for k in ("lateral raise", "upright row")):
        return "lateral_raise", EXERCISE_RULES["lateral_raise"]
    return "generic", EXERCISE_RULES["generic"]


def ensure_pose_model() -> Path:
    if MODEL_PATH.is_file() and MODEL_PATH.stat().st_size > 100_000:
        return MODEL_PATH
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    log.info("Downloading MediaPipe PoseLandmarker model to %s", MODEL_PATH)
    resp = httpx.get(MODEL_URL, follow_redirects=True, timeout=60)
    resp.raise_for_status()
    MODEL_PATH.write_bytes(resp.content)
    return MODEL_PATH


def calculate_angle(a: tuple[float, float], b: tuple[float, float], c: tuple[float, float]) -> float:
    """Compute interior angle (degrees) at vertex b formed by points a-b-c."""
    ba = (a[0] - b[0], a[1] - b[1])
    bc = (c[0] - b[0], c[1] - b[1])
    norm_ba = math.hypot(*ba)
    norm_bc = math.hypot(*bc)
    if norm_ba < 1e-6 or norm_bc < 1e-6:
        return 0.0
    cos_val = (ba[0] * bc[0] + ba[1] * bc[1]) / (norm_ba * norm_bc)
    cos_val = max(-1.0, min(1.0, cos_val))
    return round(math.degrees(math.acos(cos_val)), 1)


def _compute_torso_lean(shoulder_mid: tuple[float, float], hip_mid: tuple[float, float]) -> float:
    """Angle (degrees) of torso relative to vertical (0 = upright, 90 = horizontal)."""
    dx = abs(shoulder_mid[0] - hip_mid[0])
    dy = abs(hip_mid[1] - shoulder_mid[1])
    if dx < 1e-6 and dy < 1e-6:
        return 0.0
    return round(math.degrees(math.atan2(dx, max(dy, 1e-6))), 1)


def _best_side_angle(
    landmarks: list[Any],
    left_ids: tuple[int, int, int],
    right_ids: tuple[int, int, int],
    width: int,
    height: int,
) -> tuple[float | None, tuple[int, int] | None, float]:
    """Calculate joint angle from the side with higher landmark visibility."""
    candidates = []
    for ids in (left_ids, right_ids):
        pts = [landmarks[i] for i in ids]
        min_vis = min(float(getattr(p, "visibility", 0.0)) for p in pts)
        if min_vis >= VISIBILITY_THRESHOLD:
            a = (pts[0].x * width, pts[0].y * height)
            b = (pts[1].x * width, pts[1].y * height)
            c = (pts[2].x * width, pts[2].y * height)
            ang = calculate_angle(a, b, c)
            candidates.append((min_vis, ang, (int(b[0]), int(b[1]))))
    if not candidates:
        return None, None, 0.0
    candidates.sort(key=lambda x: x[0], reverse=True)
    best = candidates[0]
    return best[1], best[2], round(best[0], 3)


def _extract_frame_angles(landmarks: list[Any], width: int, height: int) -> tuple[dict[str, float], dict[str, tuple[int, int]]]:
    angles: dict[str, float] = {}
    coords: dict[str, tuple[int, int]] = {}

    joint_defs = {
        "knee": ((23, 25, 27), (24, 26, 28)),
        "hip": ((11, 23, 25), (12, 24, 26)),
        "elbow": ((11, 13, 15), (12, 14, 16)),
        "shoulder": ((23, 11, 13), (24, 12, 14)),
        "ankle": ((25, 27, 31), (26, 28, 32)),
    }
    for jname, (l_ids, r_ids) in joint_defs.items():
        ang, pos, _ = _best_side_angle(landmarks, l_ids, r_ids, width, height)
        if ang is not None and pos is not None:
            angles[jname] = ang
            coords[jname] = pos

    # Torso lean
    vis_sh = min(float(getattr(landmarks[11], "visibility", 0.0)), float(getattr(landmarks[12], "visibility", 0.0)))
    vis_hp = min(float(getattr(landmarks[23], "visibility", 0.0)), float(getattr(landmarks[24], "visibility", 0.0)))
    if vis_sh >= VISIBILITY_THRESHOLD and vis_hp >= VISIBILITY_THRESHOLD:
        sh_mid = ((landmarks[11].x + landmarks[12].x) * 0.5 * width, (landmarks[11].y + landmarks[12].y) * 0.5 * height)
        hp_mid = ((landmarks[23].x + landmarks[24].x) * 0.5 * width, (landmarks[23].y + landmarks[24].y) * 0.5 * height)
        angles["torso_lean"] = _compute_torso_lean(sh_mid, hp_mid)
        coords["torso_lean"] = (int((sh_mid[0] + hp_mid[0]) * 0.5), int((sh_mid[1] + hp_mid[1]) * 0.5))

    return angles, coords


def _draw_hud(
    frame: np.ndarray,
    exercise_name: str,
    phase: str,
    pose_detected: bool,
    confidence_pct: int,
    movement_status: str,
    reps: int,
    form_status: str,
    rom_status: str,
    issues: list[str],
    primary_angle_text: str,
) -> None:
    h, w = frame.shape[:2]
    scale = max(0.45, min(0.75, w / 1280.0))
    pad = 12
    box_w = min(int(w * 0.44), 410)
    box_h = 136

    # Colors (BGR)
    GREEN = (129, 185, 16)
    RED = (68, 68, 239)
    YELLOW = (11, 158, 245)
    BLUE = (245, 165, 66)
    WHITE = (247, 245, 244)
    MUTED = (175, 163, 156)

    status_color = GREEN if form_status == "CORRECT" else (RED if form_status == "INCORRECT" else YELLOW)
    pose_color = GREEN if pose_detected else RED

    overlay = frame.copy()
    cv2.rectangle(overlay, (pad, pad), (pad + box_w, pad + box_h), (18, 13, 11), -1)
    cv2.rectangle(overlay, (w - pad - box_w, pad), (w - pad, pad + box_h), (18, 13, 11), -1)
    cv2.addWeighted(overlay, 0.72, frame, 0.28, 0, frame)

    cv2.rectangle(frame, (pad, pad), (pad + box_w, pad + box_h), BLUE, 1)
    cv2.rectangle(frame, (w - pad - box_w, pad), (w - pad, pad + box_h), status_color, 1)

    font = cv2.FONT_HERSHEY_SIMPLEX
    lh = 22

    # Top-Left: Exercise Status
    lx = pad + 12
    ly = pad + 22
    cv2.putText(frame, f"EXERCISE: {exercise_name[:26]}", (lx, ly), font, scale * 0.78, WHITE, 2, cv2.LINE_AA)
    cv2.putText(frame, f"PHASE: {phase}", (lx, ly + lh), font, scale * 0.72, BLUE, 1, cv2.LINE_AA)
    cv2.putText(frame, f"POSE: {'DETECTED' if pose_detected else 'LOST'} ({confidence_pct}%)", (lx, ly + lh * 2), font, scale * 0.72, pose_color, 1, cv2.LINE_AA)
    cv2.putText(frame, f"STATUS: {movement_status[:28]}", (lx, ly + lh * 3), font, scale * 0.68, MUTED, 1, cv2.LINE_AA)
    cv2.putText(frame, f"ANGLE: {primary_angle_text}", (lx, ly + lh * 4), font, scale * 0.68, WHITE, 1, cv2.LINE_AA)

    # Top-Right: Workout Performance
    rx = w - pad - box_w + 12
    cv2.putText(frame, f"REPS: {reps}", (rx, ly), font, scale * 0.86, WHITE, 2, cv2.LINE_AA)
    cv2.putText(frame, f"FORM: {form_status}", (rx, ly + lh), font, scale * 0.74, status_color, 2, cv2.LINE_AA)
    cv2.putText(frame, f"ROM: {rom_status[:28]}", (rx, ly + lh * 2), font, scale * 0.70, WHITE, 1, cv2.LINE_AA)
    issue_txt = issues[0][:30] if issues else "No major errors"
    cv2.putText(frame, f"CHECK: {issue_txt}", (rx, ly + lh * 3), font, scale * 0.68, status_color if issues else GREEN, 1, cv2.LINE_AA)
    cv2.putText(frame, "TRACKING: MEDIAPIPE 33-PT", (rx, ly + lh * 4), font, scale * 0.64, BLUE, 1, cv2.LINE_AA)


def _draw_skeleton_and_angles(
    frame: np.ndarray,
    landmarks: list[Any],
    highlight_indices: list[int],
    angles: dict[str, float],
    angle_coords: dict[str, tuple[int, int]],
    relevant_joints: list[str],
) -> None:
    h, w = frame.shape[:2]
    highlight_set = set(highlight_indices)

    for a_idx, b_idx in POSE_CONNECTIONS:
        la, lb = landmarks[a_idx], landmarks[b_idx]
        if float(getattr(la, "visibility", 0.0)) < VISIBILITY_THRESHOLD or float(getattr(lb, "visibility", 0.0)) < VISIBILITY_THRESHOLD:
            continue
        pa = (int(la.x * w), int(la.y * h))
        pb = (int(lb.x * w), int(lb.y * h))
        is_hl = a_idx in highlight_set or b_idx in highlight_set
        cv2.line(frame, pa, pb, (55, 25, 229) if is_hl else (220, 220, 220), 2 if is_hl else 1, cv2.LINE_AA)

    for idx, lm in enumerate(landmarks):
        vis = float(getattr(lm, "visibility", 0.0))
        if vis < VISIBILITY_THRESHOLD:
            continue
        pt = (int(lm.x * w), int(lm.y * h))
        is_hl = idx in highlight_set
        cv2.circle(frame, pt, 5 if is_hl else 3, (55, 25, 229) if is_hl else (129, 185, 16), -1, cv2.LINE_AA)
        cv2.circle(frame, pt, 6 if is_hl else 4, (255, 255, 255), 1, cv2.LINE_AA)

    for jname in relevant_joints:
        if jname in angles and jname in angle_coords:
            cx, cy = angle_coords[jname]
            label = f"{jname.replace('_', ' ').title()}: {int(round(angles[jname]))} deg"
            cv2.putText(frame, label, (cx + 8, cy - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (0, 0, 0), 3, cv2.LINE_AA)
            cv2.putText(frame, label, (cx + 8, cy - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 1, cv2.LINE_AA)


def _transcode_h264(raw_path: Path, out_path: Path) -> Path:
    try:
        import imageio_ffmpeg
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        subprocess.run(
            [
                ffmpeg_exe,
                "-y",
                "-i", str(raw_path),
                "-c:v", "libx264",
                "-preset", "ultrafast",
                "-threads", "1",
                "-crf", "26",
                "-pix_fmt", "yuv420p",
                "-movflags", "+faststart",
                "-an",
                str(out_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        raw_path.unlink(missing_ok=True)
        return out_path
    except Exception as exc:
        log.warning("H.264 transcode fallback (%s); keeping raw video", exc)
        if raw_path.exists():
            raw_path.replace(out_path)
        return out_path


def process_workout_video(
    input_video_path: str,
    output_video_path: str,
    exercise_name: str,
    progress_cb: Callable[[int, str, dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """
    Process a workout video using OpenCV + MediaPipe PoseLandmarker:
    - Detects 33 body landmarks per frame
    - Computes real joint angles, movement phases, ROM, and repetitions
    - Renders skeletal tracking, live angles, and dual HUD onto processed video
    - Returns structured MediaPipe summary JSON for Groq evaluation
    """
    src = Path(input_video_path)
    if not src.is_file():
        raise FileNotFoundError(f"Video file not found: {src}")

    def emit(stage_idx: int, stage_label: str, metrics: dict[str, Any] | None = None) -> None:
        if progress_cb:
            progress_cb(stage_idx, stage_label, metrics or {})

    emit(2, "Extracting video frames", {"exercise_name": exercise_name})

    cap = cv2.VideoCapture(str(src))
    if not cap.isOpened():
        raise ValueError("Could not open video file. Ensure it is a valid MP4/MOV/WEBM/M4V video.")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    if fps <= 1.0 or fps > 120.0:
        fps = 25.0
    orig_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 640)
    orig_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 480)
    # Downscale large phone/4K videos to max 720px on longest side (even dims for H.264) to prevent OOM on Railway
    max_dim = max(orig_w, orig_h)
    if max_dim > 720:
        scale_ratio = 720.0 / max_dim
        width = max(2, int(orig_w * scale_ratio) // 2 * 2)
        height = max(2, int(orig_h * scale_ratio) // 2 * 2)
    else:
        width = max(2, orig_w // 2 * 2)
        height = max(2, orig_h // 2 * 2)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)

    out_final = Path(output_video_path)
    out_final.parent.mkdir(parents=True, exist_ok=True)
    raw_out = out_final.with_name(out_final.stem + "_raw.mp4")

    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(raw_out), fourcc, fps, (width, height))

    rule_key, rule = resolve_exercise_rule(exercise_name)
    model_file = ensure_pose_model()

    emit(3, "Detecting body landmarks", {"exercise_name": exercise_name, "fps": round(fps, 2), "total_frames": total_frames})

    options = mp_vision.PoseLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(model_file)),
        running_mode=mp_vision.RunningMode.VIDEO,
        num_poses=1,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )

    joint_history: dict[str, list[float]] = {j: [] for j in rule["relevant_joints"]}
    detected_frames = 0
    total_processed = 0
    confidence_samples: list[float] = []
    missing_landmark_counts: dict[str, int] = {}

    # Rep state machine
    reps_completed: list[dict[str, Any]] = []
    rep_state = "IDLE"  # IDLE -> IN_REP -> COMPLETED
    current_phase = rule["phase_labels"][0]
    rep_start_t = 0.0
    rep_min_angle = 999.0
    rep_max_angle = 0.0
    rep_issues: list[str] = []
    potential_errors: list[dict[str, Any]] = []

    last_emit_frame = 0
    emit_interval = max(10, int(fps * 1.5))

    with mp_vision.PoseLandmarker.create_from_options(options) as landmarker:
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            if frame.shape[1] != width or frame.shape[0] != height:
                frame = cv2.resize(frame, (width, height), interpolation=cv2.INTER_AREA)
            total_processed += 1
            timestamp_ms = int((total_processed / fps) * 1000)
            timestamp_s = round(total_processed / fps, 2)

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            res = landmarker.detect_for_video(mp_img, timestamp_ms)

            pose_detected = bool(res.pose_landmarks and len(res.pose_landmarks) > 0)
            angles: dict[str, float] = {}
            angle_coords: dict[str, tuple[int, int]] = {}
            frame_conf = 0.0
            frame_issues: list[str] = []
            form_status = "NEEDS REVIEW"
            rom_status = "Pending"
            movement_status = "Scanning pose"

            if pose_detected:
                detected_frames += 1
                lms = res.pose_landmarks[0]
                vis_vals = [float(getattr(lm, "visibility", 0.0)) for lm in lms]
                frame_conf = sum(vis_vals) / max(1, len(vis_vals))
                confidence_samples.append(frame_conf)

                # Track missing core joints
                for idx, label in [(11, "left_shoulder"), (12, "right_shoulder"), (13, "left_elbow"), (14, "right_elbow"), (23, "left_hip"), (24, "right_hip"), (25, "left_knee"), (26, "right_knee")]:
                    if vis_vals[idx] < VISIBILITY_THRESHOLD:
                        missing_landmark_counts[label] = missing_landmark_counts.get(label, 0) + 1

                angles, angle_coords = _extract_frame_angles(lms, width, height)
                for jname, val in angles.items():
                    if jname in joint_history:
                        joint_history[jname].append(val)

                primary_j = rule["primary_joint"]
                p_angle = angles.get(primary_j)
                direction = rule["direction"]

                if p_angle is not None and direction in ("flex_down", "flex_up"):
                    start_t = rule["start_thresh"]
                    target_t = rule["target_thresh"]
                    up_lbl, down_lbl = rule["phase_labels"]

                    if direction == "flex_down":
                        if rep_state == "IDLE":
                            current_phase = up_lbl
                            movement_status = "Starting position"
                            if p_angle < start_t - 8:
                                rep_state = "ECCENTRIC"
                                rep_start_t = timestamp_s
                                rep_min_angle = p_angle
                                rep_max_angle = p_angle
                                rep_issues = []
                        elif rep_state == "ECCENTRIC":
                            current_phase = down_lbl
                            movement_status = "Lowering / Eccentric"
                            rep_min_angle = min(rep_min_angle, p_angle)
                            rep_max_angle = max(rep_max_angle, p_angle)
                            if p_angle <= target_t:
                                rep_state = "CONCENTRIC"
                                movement_status = "Bottom / Peak reached"
                            elif p_angle >= start_t:
                                # Incomplete rep returned early
                                frame_issues.append(f"Incomplete ROM ({int(rep_min_angle)} deg)")
                                rep_state = "IDLE"
                        elif rep_state == "CONCENTRIC":
                            current_phase = up_lbl
                            movement_status = "Returning / Concentric"
                            rep_min_angle = min(rep_min_angle, p_angle)
                            rep_max_angle = max(rep_max_angle, p_angle)
                            if p_angle >= start_t:
                                # Completed rep!
                                ideal_max = rule.get("ideal_bottom_max", target_t)
                                if rep_min_angle > ideal_max + 8:
                                    rep_issues.append(f"Shallow depth/peak ({int(rep_min_angle)} deg)")
                                reps_completed.append({
                                    "rep_number": len(reps_completed) + 1,
                                    "start_time_s": rep_start_t,
                                    "end_time_s": timestamp_s,
                                    "min_angle_deg": round(rep_min_angle, 1),
                                    "max_angle_deg": round(rep_max_angle, 1),
                                    "rom_deg": round(rep_max_angle - rep_min_angle, 1),
                                    "detected_issues": list(dict.fromkeys(rep_issues)),
                                })
                                rep_state = "IDLE"
                                movement_status = "Rep completed"

                    elif direction == "flex_up":
                        if rep_state == "IDLE":
                            current_phase = up_lbl
                            movement_status = "Starting position"
                            if p_angle > start_t + 8:
                                rep_state = "CONCENTRIC"
                                rep_start_t = timestamp_s
                                rep_min_angle = p_angle
                                rep_max_angle = p_angle
                                rep_issues = []
                        elif rep_state == "CONCENTRIC":
                            current_phase = down_lbl
                            movement_status = "Lifting / Concentric"
                            rep_min_angle = min(rep_min_angle, p_angle)
                            rep_max_angle = max(rep_max_angle, p_angle)
                            if p_angle >= target_t:
                                rep_state = "ECCENTRIC"
                                movement_status = "Peak contraction"
                            elif p_angle <= start_t:
                                frame_issues.append(f"Incomplete ROM ({int(rep_max_angle)} deg)")
                                rep_state = "IDLE"
                        elif rep_state == "ECCENTRIC":
                            current_phase = up_lbl
                            movement_status = "Lowering / Eccentric"
                            rep_min_angle = min(rep_min_angle, p_angle)
                            rep_max_angle = max(rep_max_angle, p_angle)
                            if p_angle <= start_t:
                                ideal_min = rule.get("ideal_peak_min", target_t)
                                if rep_max_angle < ideal_min - 8:
                                    rep_issues.append(f"Incomplete peak ({int(rep_max_angle)} deg)")
                                reps_completed.append({
                                    "rep_number": len(reps_completed) + 1,
                                    "start_time_s": rep_start_t,
                                    "end_time_s": timestamp_s,
                                    "min_angle_deg": round(rep_min_angle, 1),
                                    "max_angle_deg": round(rep_max_angle, 1),
                                    "rom_deg": round(rep_max_angle - rep_min_angle, 1),
                                    "detected_issues": list(dict.fromkeys(rep_issues)),
                                })
                                rep_state = "IDLE"
                                movement_status = "Rep completed"

                    # Real-time form checks
                    max_lean = rule.get("max_torso_lean")
                    if max_lean and angles.get("torso_lean", 0.0) > max_lean:
                        msg = f"Excessive torso lean ({int(angles['torso_lean'])} deg)"
                        frame_issues.append(msg)
                        if rep_state != "IDLE":
                            rep_issues.append(msg)
                        potential_errors.append({
                            "issue": msg,
                            "timestamp_s": timestamp_s,
                            "frame": total_processed,
                            "phase": current_phase,
                            "measurement": f"torso_lean={angles['torso_lean']} deg",
                        })

                    min_hip_align = rule.get("min_hip_alignment")
                    if min_hip_align and angles.get("hip", 180.0) < min_hip_align:
                        msg = f"Hip sag / pike ({int(angles['hip'])} deg)"
                        frame_issues.append(msg)
                        if rep_state != "IDLE":
                            rep_issues.append(msg)
                        potential_errors.append({
                            "issue": msg,
                            "timestamp_s": timestamp_s,
                            "frame": total_processed,
                            "phase": current_phase,
                            "measurement": f"hip={angles['hip']} deg",
                        })

                    rom_status = "On target" if not frame_issues else "Check depth/posture"
                    form_status = "INCORRECT" if frame_issues else "CORRECT"
                else:
                    movement_status = "Landmark tracking active"
                    rom_status = "Generic tracking"
                    form_status = "NEEDS REVIEW" if not rule["supported"] else "NEEDS REVIEW"

                _draw_skeleton_and_angles(
                    frame,
                    lms,
                    rule["highlight_landmarks"],
                    angles,
                    angle_coords,
                    rule["relevant_joints"],
                )
            else:
                movement_status = "No pose detected"
                rom_status = "Unavailable"
                form_status = "NEEDS REVIEW"

            p_j = rule["primary_joint"]
            p_val = angles.get(p_j)
            p_txt = f"{p_j.upper()} {int(round(p_val))} deg" if p_val is not None else "N/A"

            _draw_hud(
                frame=frame,
                exercise_name=exercise_name,
                phase=current_phase,
                pose_detected=pose_detected,
                confidence_pct=int(round(frame_conf * 100)),
                movement_status=movement_status,
                reps=len(reps_completed),
                form_status=form_status,
                rom_status=rom_status,
                issues=frame_issues,
                primary_angle_text=p_txt,
            )

            writer.write(frame)

            if total_processed - last_emit_frame >= emit_interval:
                last_emit_frame = total_processed
                stage_idx = 4 if total_processed < max(1, total_frames) * 0.4 else (5 if total_processed < max(1, total_frames) * 0.75 else 6)
                stage_lbl = (
                    "Calculating joint angles"
                    if stage_idx == 4
                    else ("Analyzing movement phases" if stage_idx == 5 else "Detecting repetitions")
                )
                emit(stage_idx, stage_lbl, {
                    "exercise_name": exercise_name,
                    "phase": current_phase,
                    "reps": len(reps_completed),
                    "confidence_pct": int(round(frame_conf * 100)),
                    "form_status": form_status,
                    "angles": angles,
                    "frames_processed": total_processed,
                    "total_frames": total_frames,
                })

    cap.release()
    writer.release()
    gc.collect()

    emit(7, "Preparing MediaPipe analysis data", {
        "exercise_name": exercise_name,
        "reps": len(reps_completed),
        "frames_processed": total_processed,
    })

    _transcode_h264(raw_out, out_final)

    # Summarize joint angles
    joint_summaries: dict[str, dict[str, Any]] = {}
    for jname, vals in joint_history.items():
        if vals:
            joint_summaries[jname] = {
                "min_deg": round(min(vals), 1),
                "max_deg": round(max(vals), 1),
                "avg_deg": round(sum(vals) / len(vals), 1),
                "rom_deg": round(max(vals) - min(vals), 1),
                "sample_count": len(vals),
            }

    avg_conf = round(sum(confidence_samples) / max(1, len(confidence_samples)), 3)
    detection_rate = round(detected_frames / max(1, total_processed), 3)
    duration_s = round(total_processed / fps, 2)

    limitations: list[str] = []
    if not rule["supported"]:
        limitations.append(
            f"'{exercise_name}' is not mapped to pre-calibrated angle thresholds; MediaPipe tracked all visible landmarks and angles for Groq interpretation."
        )
    if detection_rate < 0.7:
        limitations.append(
            f"Pose was detected in {int(detection_rate * 100)}% of frames; occlusion or framing may reduce accuracy."
        )
    if avg_conf < 0.65:
        limitations.append(f"Average landmark confidence was {int(avg_conf * 100)}%, which is moderate/low.")
    if missing_landmark_counts:
        top_missing = sorted(missing_landmark_counts.items(), key=lambda x: x[1], reverse=True)[:4]
        limitations.append(
            "Intermittently occluded landmarks: " + ", ".join(f"{k} ({v} frames)" for k, v in top_missing)
        )
    limitations.append("2D single-camera pose estimation cannot directly measure 3D bar path depth or rotational torque.")

    # Deduplicate potential_errors by ~1s buckets so payload stays concise
    dedup_errors: list[dict[str, Any]] = []
    seen_buckets: set[tuple[str, int]] = set()
    for err in potential_errors:
        key = (err["issue"], int(err["timestamp_s"]))
        if key not in seen_buckets:
            seen_buckets.add(key)
            dedup_errors.append(err)
        if len(dedup_errors) >= 20:
            break

    return {
        "exercise_name": exercise_name,
        "rule_profile": rule_key,
        "exercise_supported_by_rules": rule["supported"],
        "video_info": {
            "duration_seconds": duration_s,
            "fps": round(fps, 2),
            "total_frames": total_processed,
            "resolution": f"{width}x{height}",
        },
        "pose_reliability": {
            "detected_frames": detected_frames,
            "detection_rate": detection_rate,
            "avg_landmark_confidence": avg_conf,
            "missing_landmark_counts": missing_landmark_counts,
        },
        "joint_angle_summaries": joint_summaries,
        "total_reps_detected": len(reps_completed),
        "repetitions": reps_completed,
        "potential_form_errors": dedup_errors,
        "limitations": limitations,
    }
