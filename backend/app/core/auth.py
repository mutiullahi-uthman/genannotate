import time

from fastapi import Depends
from fastapi import HTTPException
from fastapi import status

from fastapi.security import HTTPAuthorizationCredentials
from fastapi.security import HTTPBearer

from sqlalchemy.orm import Session

from app.core.enums import UserStatus
from app.core.firebase import firebase_auth
from app.core.logging import logger
from app.database.session import get_db
from app.models.user import User


security = HTTPBearer(
    description="Use a Firebase ID token as the bearer token.",
)
ACCESS_TOKEN_MAX_AGE_SECONDS = 5 * 60
CLOCK_SKEW_SECONDS = 5


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(
        security,
    ),
    db: Session = Depends(get_db),
) -> User:
    decoded = verify_firebase_token(
        credentials.credentials
    )
    user = (
        db.query(User)
        .filter(
            User.firebase_uid == decoded["uid"]
        )
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    if not user.active or user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive",
        )

    return user


def verify_firebase_token(token: str) -> dict:
    try:
        decoded = firebase_auth.verify_id_token(
            token,
            check_revoked=True,
            clock_skew_seconds=CLOCK_SKEW_SECONDS,
        )
    except Exception as exc:
        logger.warning("Authentication failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
        ) from exc

    issued_at = decoded.get("iat")
    current_time = time.time()
    if (
        not isinstance(issued_at, int)
        or isinstance(issued_at, bool)
        or issued_at > current_time + CLOCK_SKEW_SECONDS
        or current_time - issued_at > ACCESS_TOKEN_MAX_AGE_SECONDS
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired",
        )

    return decoded