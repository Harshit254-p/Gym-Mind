import pytest
from pydantic import ValidationError
from app.schemas.domain import GoalIn, WeightRecordIn

def test_goal_schema_accepts_multiple_goal_types():
    x=GoalIn(category="weight_gain",title="Gain 5 kg",start_date="2026-12-14",target_value=75,unit="kg")
    assert x.category=="weight_gain"

def test_weight_must_be_positive():
    with pytest.raises(ValidationError):
        WeightRecordIn(recorded_at="2026-12-14T10:00:00Z",weight_kg=-1)
