"""The shared key of CONTRACT.md § 1: every call except /health sends Authorization: Bearer <key>."""

import secrets

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.responses import ApiError

_bearer = HTTPBearer(auto_error=False)  # we answer 401 ourselves, in the contract's format


def require_key(request: Request, credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> None:
    expected = request.app.state.settings.api_key
    # compare_digest: the time taken does not tell how much of the key was right.
    if credentials is None or not secrets.compare_digest(credentials.credentials.encode(), expected.encode()):
        raise ApiError(401, "Missing or wrong key")
