from time import perf_counter

from fastapi import APIRouter, Depends, FastAPI
from fastapi import Request, Response
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.core.config import settings
from app.core.metrics import record_http_request, render_metrics
from app.core.project_context import get_active_project_membership
from app.core.rate_limit import limiter
from app.core.telemetry import initialize_telemetry

from app.api.auth.router import (
    router as auth_router,
)

from app.api.projects.router import (
    router as projects_router,
)

from app.api.guidelines.router import (
    router as guidelines_router,
)

from app.api.datasets.router import (
    router as datasets_router,
)

from app.api.uploads.router import (
    router as uploads_router,
)

from app.api.imports.router import (
    router as imports_router,
)

from app.api.queue.router import (
    router as queue_router,
)

from app.api.annotations.router import (
    router as annotations_router,
)

from app.api.review.router import (
    router as review_router,
)

from app.api.reports.router import (
    router as reports_router,
)

from app.api.exports.router import (
    router as exports_router,
)

from app.api.audits.router import (
    router as audits_router,
)

from app.api.codebooks.router import (
    router as codebooks_router,
)

from app.api.users.router import (
    router as users_router,
)

from app.api.assignments.router import (
    router as assignments_router,
)
from app.api.records.router import (
    router as records_router,
)

initialize_telemetry()


app = FastAPI(
    title="GenAnnotate API",
    version=settings.APP_VERSION,
    description=(
        "REST API for GenAnnotate. Authenticate with a Firebase ID token using "
        "the Bearer scheme. Project-scoped endpoints also require the active "
        "project UUID in the `X-Project-ID` header."
    ),
    openapi_tags=[
        {
            "name": "Authentication",
            "description": "Synchronize Firebase identities and inspect the current user.",
        },
        {
            "name": "Projects",
            "description": "List and create projects and manage project membership context.",
        },
        {
            "name": "Queue",
            "description": "Retrieve assigned annotation work and queue statistics.",
        },
        {
            "name": "Annotations",
            "description": "Create, update, and retrieve annotation work.",
        },
        {
            "name": "Project guidelines",
            "description": "Manage project guideline drafts, publications, and acknowledgements.",
        },
        {
            "name": "Audit Trail",
            "description": "Review project audit events.",
        },
        {
            "name": "Exports",
            "description": "Create and retrieve dataset exports.",
        },
        {
            "name": "Reports",
            "description": "Retrieve project reporting and annotation metrics.",
        },
        {
            "name": "Review",
            "description": "Review and adjudicate submitted annotations.",
        },
        {
            "name": "Datasets",
            "description": "Create datasets and manage dataset versions and configuration.",
        },
        {
            "name": "Uploads",
            "description": "Create signed upload URLs and complete dataset file uploads.",
        },
        {
            "name": "Imports",
            "description": "Validate source files and manage dataset import jobs.",
        },
        {
            "name": "Codebooks",
            "description": "Manage codebooks and their labels.",
        },
        {
            "name": "Users",
            "description": "Manage project users and their roles.",
        },
        {
            "name": "Assignments",
            "description": "Assign annotation work to project annotators.",
        },
        {
            "name": "Records",
            "description": "Retrieve records and their annotation workspace data.",
        },
    ],
)

app.state.limiter = limiter
app.add_exception_handler(
    RateLimitExceeded,
    _rate_limit_exceeded_handler,
)
app.add_middleware(SlowAPIMiddleware)

SUPPORTED_HTTP_METHODS = {
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "HEAD",
    "OPTIONS",
}


@app.middleware("http")
async def record_request_metrics(request: Request, call_next):
    if request.url.path == "/metrics":
        return await call_next(request)

    method = (
        request.method
        if request.method in SUPPORTED_HTTP_METHODS
        else "OTHER"
    )
    started_at = perf_counter()
    status_code = 500

    try:
        response = await call_next(request)
        status_code = response.status_code
        return response
    finally:
        record_http_request(
            method,
            status_code,
            perf_counter() - started_at,
        )


@app.get("/metrics", include_in_schema=False)
def metrics_endpoint():
    content, media_type = render_metrics()
    return Response(content=content, media_type=media_type)


api_router = APIRouter(prefix=settings.API_V1_PREFIX)


@api_router.get("/health", include_in_schema=False)
def health_check():
    return {"status": "ok"}


api_router.include_router(auth_router)
api_router.include_router(projects_router)

for project_router in (
    queue_router,
    annotations_router,
    guidelines_router,
    audits_router,
    exports_router,
    reports_router,
    review_router,
    datasets_router,
    uploads_router,
    imports_router,
    codebooks_router,
    users_router,
    assignments_router,
    records_router,
):
    api_router.include_router(
        project_router,
        dependencies=[Depends(get_active_project_membership)],
    )

app.include_router(api_router)

fastapi_app = app
app = CORSMiddleware(
    app=fastapi_app,
    allow_origins=settings.FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
