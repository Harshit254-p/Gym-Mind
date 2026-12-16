from pydantic import BaseModel, EmailStr, Field, field_validator
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=100)
    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v): return v.strip()
class LoginIn(BaseModel):
    email: EmailStr
    password: str
class UserOut(BaseModel):
    id: str
    email: EmailStr
    full_name: str
class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
