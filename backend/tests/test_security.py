from app.core.security import hash_password, verify_password, create_access_token, decode_access_token

def test_password_hash_and_verify():
    hashed=hash_password("ExamplePass123!")
    assert hashed != "ExamplePass123!"
    assert verify_password("ExamplePass123!",hashed)
    assert not verify_password("wrong",hashed)

def test_jwt_roundtrip():
    token=create_access_token("507f1f77bcf86cd799439011")
    assert decode_access_token(token)["sub"]=="507f1f77bcf86cd799439011"
