"""The response format of CONTRACT.md § 1, the same as the site's own API."""

from typing import Any, Generic, Literal, TypeVar

from fastapi.responses import JSONResponse
from pydantic import BaseModel

T = TypeVar("T")


class Envelope(BaseModel, Generic[T]):
    # A successful answer: { "success": true, "code": 200, "data": ... }.
    success: Literal[True] = True
    code: int = 200
    data: T


def ok(data: Any, code: int = 200) -> dict:
    return {"success": True, "code": code, "data": data}


class ApiError(Exception):
    # An expected error, answered as { success: false, code, message[, errors] }.
    def __init__(self, code: int, message: str, errors: list[dict] | None = None):
        super().__init__(message)
        self.code, self.message, self.errors = code, message, errors


def error_response(code: int, message: str, errors: list[dict] | None = None) -> JSONResponse:
    body: dict[str, Any] = {"success": False, "code": code, "message": message}
    if errors:
        body["errors"] = errors
    return JSONResponse(status_code=code, content=body)
