"""Every error leaves the API in the contract's format, with its reason; internals never leak."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.responses import ApiError, error_response

logger = logging.getLogger("reco")
_MESSAGES = {404: "Not found", 405: "Method not allowed"}


def _field(location: tuple) -> str:
    # ("body", "preferences", "allergens", 0) -> "preferences.allergens.0"
    parts = [str(p) for p in location if p != "body"]
    return ".".join(parts) or "body"


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def expected(_: Request, exc: ApiError):
        return error_response(exc.code, exc.message, exc.errors)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError):
        # 400 with one entry per invalid field (CONTRACT.md § 1), never FastAPI's default 422.
        errors = [{"field": _field(e["loc"]), "message": e["msg"]} for e in exc.errors()]
        return error_response(400, "Invalid request", errors)

    @app.exception_handler(StarletteHTTPException)
    async def http(_: Request, exc: StarletteHTTPException):
        # Unknown path or wrong method: same format, short message.
        return error_response(exc.status_code, _MESSAGES.get(exc.status_code, "Error"))

    @app.exception_handler(Exception)
    async def unexpected(request: Request, exc: Exception):
        # A bug: logged with its details here, answered without them.
        logger.exception("unexpected error on %s %s", request.method, request.url.path)
        return error_response(500, "Internal error")
