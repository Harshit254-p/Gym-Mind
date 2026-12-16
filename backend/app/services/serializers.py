from bson import ObjectId
from datetime import datetime

def serialize(doc: dict) -> dict:
    if not doc: return doc
    out = dict(doc)
    if "_id" in out: out["id"] = str(out.pop("_id"))
    for k,v in list(out.items()):
        if isinstance(v, ObjectId): out[k] = str(v)
    return out
