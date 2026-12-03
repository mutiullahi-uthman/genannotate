from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest


HTTP_REQUESTS = Counter(
    "genannotate_http_requests",
    "Total HTTP requests handled by the API.",
    labelnames=("method", "status_code"),
)
HTTP_REQUEST_DURATION = Histogram(
    "genannotate_http_request_duration_seconds",
    "HTTP request duration in seconds.",
    labelnames=("method", "status_code"),
)


def record_http_request(
    method: str,
    status_code: int,
    duration_seconds: float,
) -> None:
    labels = (method, str(status_code))
    HTTP_REQUESTS.labels(*labels).inc()
    HTTP_REQUEST_DURATION.labels(*labels).observe(duration_seconds)


def render_metrics() -> tuple[bytes, str]:
    return generate_latest(), CONTENT_TYPE_LATEST
