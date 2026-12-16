from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError
from app.database.mongodb import get_db
from app.schemas.auth import RegisterIn, LoginIn, TokenOut, UserOut
from app.core.security import hash_password, verify_password, create_access_token
from app.core.dependencies import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])
@router.post("/register", response_model=TokenOut, status_code=201)
def register(data: RegisterIn, db: Database = Depends(get_db)):
    now=datetime.now(timezone.utc); doc={"email":data.email.lower(),"full_name":data.full_name,"password_hash":hash_password(data.password),"is_active":True,"created_at":now,"updated_at":now}
    try: result=db.users.insert_one(doc)
    except DuplicateKeyError: raise HTTPException(409,"An account with this email already exists")
    db.user_profiles.insert_one({"user_id":str(result.inserted_id),"units":"metric","created_at":now,"updated_at":now})
    user=UserOut(id=str(result.inserted_id),email=doc["email"],full_name=doc["full_name"])
    return TokenOut(access_token=create_access_token(user.id),user=user)
@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, db: Database = Depends(get_db)):
    user=db.users.find_one({"email":data.email.lower()})
    if not user or not user.get("is_active") or not verify_password(data.password,user["password_hash"]): raise HTTPException(status_code=401,detail="Incorrect email or password",headers={"WWW-Authenticate":"Bearer"})
    out=UserOut(id=str(user["_id"]),email=user["email"],full_name=user["full_name"])
    db.users.update_one({"_id":user["_id"]},{"$set":{"last_login_at":datetime.now(timezone.utc)}})
    return TokenOut(access_token=create_access_token(out.id),user=out)
@router.get("/me", response_model=UserOut)
def me(user=Depends(get_current_user)):
    return UserOut(id=user["id"],email=user["email"],full_name=user["full_name"])
