from bson import ObjectId
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo.database import Database
from app.database.mongodb import get_db
from app.core.security import decode_access_token

bearer = HTTPBearer(auto_error=True)

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer), db: Database = Depends(get_db)) -> dict:
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = payload.get("sub")
        if not user_id or not ObjectId.is_valid(user_id):
            raise ValueError("Invalid subject")
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token", headers={"WWW-Authenticate": "Bearer"})
    user = db.users.find_one({"_id": ObjectId(user_id), "is_active": True})
    if not user:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    user["id"] = str(user.pop("_id"))
    return user

def require_health_consent(user: dict = Depends(get_current_user), db: Database = Depends(get_db)) -> dict:
    consent = db.consent_records.find_one({"user_id": user["id"], "health_data": True, "withdrawn_at": None})
    if not consent:
        raise HTTPException(status_code=403, detail="Explicit health-data consent is required")
    return user
