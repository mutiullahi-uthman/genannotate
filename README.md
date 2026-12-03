# GenAnnotate

GenAnnotate is a role-aware web application for managing annotation datasets and codebooks, assigning records, reviewing annotations, and tracking imports and exports. It consists of a Next.js frontend and a FastAPI backend, with PostgreSQL for application data, Redis/Celery for background jobs, Firebase Authentication, and Google Cloud Storage for files.

## Features

- Role-aware navigation and protected backend operations
- Dataset, configurable annotation workspace, and review workflows
- Annotator dashboard with project-specific progress and prioritized assigned work
- Versioned project guidelines with annotator acknowledgements
- Live API connection quality and offline status
- Codebook and user management
- Import and export job tracking with automatic progress refresh
- Dashboard charts, reusable data tables, loading states, and toast/error feedback
- Persistent dark mode

## Architecture

| Component | Location | Technology |
| --- | --- | --- |
| Web application | `frontend/` | Next.js 16, React, TypeScript |
| REST API | `backend/app/` | FastAPI, SQLAlchemy |
| Database and schema migrations | `backend/` | PostgreSQL, Alembic |
| Background jobs | `backend/app/tasks/` | Celery, Redis |
| Authentication | Frontend and backend | Firebase Authentication and Admin SDK |
| File storage | Backend | Google Cloud Storage |

The frontend is served at `http://localhost:3000`. The Compose setup exposes the API at `http://localhost:8001`, Grafana at `http://localhost:3001`, and Prometheus at `http://localhost:9090`. The API's interactive Swagger UI is at `http://localhost:8001/docs` and its OpenAPI JSON contract is at `http://localhost:8001/openapi.json`. In Swagger UI, use **Authorize** with a Firebase ID token as a Bearer token. Project-scoped operations also need the active project UUID in the `X-Project-ID` header.

## Requirements

- Docker Desktop with Docker Compose (recommended for the backend services)
- Node.js 20.19–20.x, 22.12–22.x, or 23.2+ and npm
- Firebase project credentials for authentication
- A Google Cloud Storage bucket and Google Cloud credentials
- Google Cloud CLI for local Application Default Credentials

The backend Docker image uses Python 3.14. A local Python setup should use Python 3.14 to match it.

## Getting started with Docker

Run these commands from the repository root in WSL:

1. Create local environment files from the committed templates:

   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

2. Set `GCS_BUCKET_NAME=genannotate` and `GCS_SIGNING_SERVICE_ACCOUNT` in `backend/.env`. The signing account must have access to the bucket; the identity from Application Default Credentials must have the Service Account Token Creator role on that account. Enable the IAM Service Account Credentials API for the project. Configure Google Cloud credentials with Application Default Credentials:

   ```bash
   gcloud auth application-default login
   ```

   The Compose API and worker mount the Windows ADC file (`%APPDATA%\gcloud\application_default_credentials.json`) read-only. When running the backend directly, the Google Cloud client uses ADC from the current user's environment. In deployed environments, prefer a workload identity or attached service account with access to the bucket rather than a downloaded service-account key.

3. Edit both `.env` files and replace the example Firebase web app/Admin SDK values. Firebase sign-in also requires the appropriate sign-in provider to be enabled and `localhost` to be authorized in Firebase.

   `FIREBASE_PRIVATE_KEY` in `backend/.env` should use escaped `\n` sequences between key lines. Do not commit either `.env` file or put real credentials in the example files.

   Keep the bucket private. The browser uploads dataset files directly to GCS using short-lived signed URLs; the API stores object keys only. Exports are also private and are downloaded through short-lived signed URLs.

   Configure bucket CORS for the frontend origin before using browser uploads. Replace `https://app.example.org` in `backend/gcs-cors.json` with the deployed frontend origin, then run:

   ```bash
   gcloud storage buckets update gs://YOUR_BUCKET --cors-file=backend/gcs-cors.json
   ```

4. Start the backend, database, migrations, Redis, Celery worker, Prometheus, and Grafana:

   ```bash
   docker compose -f backend/docker-compose.yml up --build
   ```

   Compose runs `alembic upgrade head` before starting the API and worker. Open Grafana at `http://localhost:3001` and sign in with `admin` / `admin` unless you set `GRAFANA_ADMIN_PASSWORD` in `backend/.env`. The **GenAnnotate API** dashboard is provisioned automatically. Prometheus scrapes API metrics every 15 seconds and retains them for 15 days.

5. In a separate terminal, install frontend dependencies and start Next.js:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

   Open `http://localhost:3000`.

Stop the Compose services with `docker compose -f backend/docker-compose.yml down`. PostgreSQL and monitoring data volumes are retained. To remove all local database and monitoring data, use `docker compose -f backend/docker-compose.yml down -v`.

The Compose file's default PostgreSQL and Grafana credentials are for local development only. Set `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `GRAFANA_ADMIN_PASSWORD` appropriately before using this setup in a shared or production environment. Prometheus and Grafana host ports bind to localhost. The API's `/metrics` endpoint is unauthenticated; request metrics use only method and status labels (not paths or users), alongside standard Python process metrics. Restrict API access to trusted networks in deployed environments.

## Local backend development

You can run PostgreSQL and Redis through Compose while running the API directly. From the repository root:

```bash
docker compose -f backend/docker-compose.yml up -d postgres redis
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

Ensure `backend/.env` contains valid credentials and local connection URLs (`localhost` for PostgreSQL and Redis). In a second terminal, start the worker from `backend/` with the same virtual environment:

```bash
celery -A app.tasks.celery_app worker --loglevel=info
```

For frontend development, create `frontend/.env` from its example, then run `npm ci` and `npm run dev` from `frontend/`.

## Environment variables

The complete variable lists and placeholder values are in [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example).

### Backend

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy database connection |
| `REDIS_URL` | Redis connection |
| `CELERY_BROKER_URL` | Celery task broker |
| `CELERY_RESULT_BACKEND` | Celery result storage |
| `FIREBASE_PROJECT_ID` | Firebase project identifier |
| `FIREBASE_CLIENT_EMAIL` | Firebase Admin service-account email |
| `FIREBASE_PRIVATE_KEY` | Firebase Admin service-account private key |
| `GCS_BUCKET_NAME` | Google Cloud Storage bucket used for uploaded files |
| `GCS_SIGNING_SERVICE_ACCOUNT` | Service account used to sign Storage URLs through IAM |
| `FRONTEND_ORIGINS` | JSON array of allowed frontend origins for browser API requests |
| `APP_ENV` | Deployment environment label used in Sentry events (set to `production` when deployed) |
| `APP_VERSION` | Release version attached to backend Sentry events |
| `SENTRY_DSN` | Optional Sentry project DSN for API and Celery error reporting |
| `GRAFANA_ADMIN_PASSWORD` | Grafana admin password; defaults to `admin` for local development |

### Frontend

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Backend API base URL |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional Sentry project DSN for frontend error reporting |
| `NEXT_PUBLIC_SENTRY_RELEASE` | Optional frontend release identifier, set at build time for production |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web-app API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Authentication domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project identifier |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase Storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase web-app ID |

### Error monitoring and alerts

Error reporting is disabled until the Sentry DSNs are configured. Create Sentry projects for the FastAPI backend and Next.js frontend, then set their DSNs in `backend/.env` and `frontend/.env` respectively. The backend also uses its `APP_ENV` and `APP_VERSION` values to label events; the frontend uses `NODE_ENV`.

The SDKs capture unhandled application errors and backend worker failures. They do not collect performance traces, session replays, user identities, request URLs or bodies, cookies, headers, query strings, database parameters, local variables, source context, breadcrumb content, or exception messages. Source-map uploads are explicitly disabled to avoid sending source code to Sentry; production frontend stack locations may therefore be minified. For production, set backend `APP_ENV=production` and `APP_VERSION` to the deployed version, and set frontend `NEXT_PUBLIC_SENTRY_RELEASE` at build time to a unique release identifier. `NODE_ENV` is set by Next.js. The linked Sentry projects have production-only email alerts for new issues and regressions, sent to the project team with a 30-minute notification interval. Configure equivalent rules and recipients if you use different Sentry projects, or connect Slack if you prefer Slack alerts. Keep Sentry access restricted to the development team and review Sentry's data-retention and privacy settings before production use.

`NEXT_PUBLIC_*` values are included in the browser bundle; do not put server credentials in them. Keep Firebase Admin credentials private. The repository ignore rules exclude local environment files and credential artifacts while allowing the `.env.example` templates to be tracked.

## Application routes

| Route | Purpose |
| --- | --- |
| `/login` | Sign in |
| `/dashboard` | Work overview and charts |
| `/datasets` | Browse and manage datasets |
| `/assignments` | Assign records, distribute them evenly, or unassign assigned records |
| `/queue` | Annotation queue |
| `/review` | Review workflow |
| `/reports` | Reports |
| `/exports` | Export jobs and history |
| `/codebooks` | Codebook management |
| `/guidelines` | Project annotation guidelines |
| `/users` | Project membership and role management |

Projects scope datasets, records, annotations, memberships, and exports. Select an active project in the sidebar; its ID is sent with API requests and the backend checks membership and role for every project-scoped operation. New Firebase users join the default project as annotators. An Admin can create projects and manage each project's memberships and roles from the sidebar and **Users** page. Backend permission checks remain authoritative.

Before annotation can begin, configure each dataset version with a published codebook and its approved frequency and risk choices from the dataset page. Published project guidelines must also be acknowledged by annotators. The workspace autosaves drafts and records evidence against an exact transcript span; dataset-version annotation settings lock when annotation work starts. Create a new dataset version to change those settings without changing the meaning of existing work.

| Role | Main capabilities |
| --- | --- |
| Admin | All backend permissions, including user management |
| Supervisor | Assign records, approve reviews, manage codebooks, create datasets, and generate exports |
| Research lead | Manage codebooks, create datasets, and generate exports |
| Annotator | Annotation workflow without management permissions |

### Creating the first Admin

There is no public endpoint or self-service flow for granting Admin access. First, sign in to GenAnnotate once with the account that should become the initial Admin. From the repository root, rebuild and start the backend API so its image includes the bootstrap command, then run it:

```bash
docker compose -f backend/docker-compose.yml up --build -d api
docker compose -f backend/docker-compose.yml exec api python -m app.bootstrap_admin --email you@example.com
```

The command only promotes an existing active account and only when no Admin exists. It serializes concurrent attempts and refuses to run after an Admin has been created. Once promoted, sign out and back in, then use **Users** in the application to assign roles to other accounts. Keep access to this command limited to trusted operators.

## Imports and background jobs

Dataset uploads accept CSV, XLSX, and JSON. Files are uploaded directly to private GCS with a short-lived signed PUT URL, then verified by the API before they can be imported. Every successful import creates an immutable dataset version. Required fields, aliases, and validation rules are documented in [`backend/IMPORT_FORMAT.md`](backend/IMPORT_FORMAT.md). Import and export jobs run through Celery; keep the worker running for jobs to complete. Completed exports are saved as private GCS objects and exposed through short-lived signed download links. Active job progress is refreshed by polling the API every two seconds.

All application endpoints are mounted under `/api/v1`. The frontend appends this prefix to `NEXT_PUBLIC_API_URL`, which should contain the API origin (for example `http://localhost:8001`). The import workflow uses a `QUEUED` job state. Apply the Alembic migrations before using this workflow; the Docker Compose startup does this automatically.

## Checks and tests

From `frontend/`:

```bash
npm run lint
npm run build
```

From `backend/`, with backend dependencies installed:

```bash
python -m unittest discover -s tests -v
```

The backend tests use Python's `unittest` runner.

## Production deployment

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for the Vercel, Google Cloud, and GitHub Actions deployment setup.

## Repository layout

```text
backend/
  app/                 FastAPI application, APIs, models, and Celery tasks
  migrations/          Alembic migrations
  tests/               Backend tests
  docker-compose.yml   Local PostgreSQL, Redis, migration, API, and worker services
frontend/
  src/app/             Next.js routes
  src/components/      Shared UI and application shell
  src/lib/             API, authentication, and client utilities
```
