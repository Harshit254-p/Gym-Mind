from typing import Literal
from pydantic import BaseModel, Field


SeverityLevel = Literal["low", "moderate", "high"]
FormStatus = Literal["CORRECT", "INCORRECT", "NEEDS REVIEW"]


class RepetitionDetail(BaseModel):
    rep_number: int = Field(ge=1)
    starting_position: str
    movement_phases: list[str] = Field(default_factory=list)
    key_joint_angles: dict[str, str | float | int] = Field(default_factory=dict)
    detected_issues: list[str] = Field(default_factory=list)
    severity: SeverityLevel = "low"
    timestamp_range: str = ""
    correction: str = ""


class JointAngleSummary(BaseModel):
    joint: str
    measured_angle_deg: float | None = None
    min_angle_deg: float | None = None
    max_angle_deg: float | None = None
    avg_angle_deg: float | None = None
    expected_interpretation: str = ""
    reliability: Literal["high", "moderate", "low", "unavailable"] = "moderate"


class FormIssue(BaseModel):
    mistake_name: str
    description: str
    body_part_or_joint: str
    movement_phase: str
    timestamp: str
    supporting_measurement: str
    why_it_matters: str
    how_to_correct: str
    severity: SeverityLevel = "moderate"


class RangeOfMotionAssessment(BaseModel):
    assessment: str
    is_complete: bool | None = None
    detected_restrictions: list[str] = Field(default_factory=list)
    supporting_measurements: list[str] = Field(default_factory=list)


class VideoAnalysisReport(BaseModel):
    exercise_name: str
    total_reps: int = Field(ge=0)
    overall_score: int = Field(ge=0, le=100)
    form_status: FormStatus = "NEEDS REVIEW"
    overall_assessment: str
    repetition_analysis: list[RepetitionDetail] = Field(default_factory=list)
    joint_angle_analysis: list[JointAngleSummary] = Field(default_factory=list)
    form_issues: list[FormIssue] = Field(default_factory=list)
    range_of_motion: RangeOfMotionAssessment
    strengths: list[str] = Field(default_factory=list)
    improvement_plan: list[str] = Field(default_factory=list)
    final_recommendations: str
    analysis_confidence: Literal["high", "moderate", "low"] = "moderate"
    limitations: list[str] = Field(default_factory=list)
