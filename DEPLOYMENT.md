# Production deployment

The frontend is deployed by Vercel's Git integration. GitHub Actions checks frontend changes and builds the backend image; pushes to `main` also run database migrations, deploy the API to Cloud Run, and update the Celery worker on Compute Engine.

This repository prepares the application pipeline, not the Google Cloud infrastructure. Provision the services below before enabling production deploys.

## Vercel

1. Import this GitHub repository into Vercel.
2. Set the project **Root Directory** to `frontend` and the production branch to `main`.
3. In the project **Settings → Domains**, add `genannotate.gencurate.com` and follow Vercel's verification instructions.
4. Configure the following Production environment variables. Add Preview variables separately if Preview deployments should call a test backend.
   - `NEXT_PUBLIC_API_URL`: Cloud Run API origin only, without `/api/v1` (for example `https://api.example.org`).
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - Optionally, `NEXT_PUBLIC_SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_RELEASE`.
5. Add `genannotate.gencurate.com` to Firebase Authentication's authorized domains. The backend deploy workflow allows it through `FRONTEND_ORIGINS`.

Vercel builds and deploys commits to `main` and creates Preview deployments for pull requests. The `Frontend CI` workflow independently runs ESLint and a production build. Preview domains must be added to the backend deploy workflow's `FRONTEND_ORIGINS` allow-list and the GCS bucket CORS policy before using them against a backend.

### Bluehost DNS for `genannotate.gencurate.com`

Keep Bluehost as the DNS provider; do not change the domain's nameservers just to connect this subdomain. In Vercel **Project Settings → Domains**, add `genannotate.gencurate.com` and copy the CNAME target Vercel displays for this project. The target is project-specific, so use that value rather than a generic Vercel hostname.

In Bluehost's DNS Zone Editor, create a `CNAME` record with:

- **Host/Name:** `genannotate`
- **Target/Points to:** the exact CNAME target shown by Vercel
- **TTL:** leave the default

Remove any conflicting `A`, `AAAA`, or `CNAME` record for the `genannotate` host. Do not remove unrelated records (such as MX records). If Vercel asks you to verify domain ownership, add its requested TXT record in Bluehost as well. Wait for DNS propagation, then confirm Vercel reports the domain as configured and its HTTPS certificate as valid. The existing `genannotate-5epd.vercel.app` URL remains available.

The backend deploy workflow sets `FRONTEND_ORIGINS` to `["https://genannotate.gencurate.com","https://genannotate-5epd.vercel.app"]` and verifies the Vercel CORS preflight response. The bucket CORS configuration in `backend/gcs-cors.json` includes both origins; apply it to the private bucket with the command in the repository setup guide. The Firebase authorized-domains list should also include both hostnames.

See Vercel's [custom domain setup guide](https://vercel.com/docs/domains/working-with-domains/add-a-domain) for the current verification and DNS status.

## Google Cloud resources

Create these resources in the same project, and configure networking between the API, database, Redis, and worker:

- An Artifact Registry Docker repository in `GCP_ARTIFACT_REGISTRY_LOCATION`.
- A Cloud Run API service and a Cloud Run Job for migrations. The deploy workflow updates the job image and runs `alembic upgrade head` before deploying the API.
- A Cloud SQL for PostgreSQL instance and Memorystore for Redis.
- A Compute Engine VM for the Celery worker. Install Docker and the Google Cloud CLI, enable OS Login, and allow IAP TCP forwarding. The VM service account needs Artifact Registry Reader access to pull the image.
- A private Cloud Storage bucket for dataset files and exports. Configure its CORS policy for the Vercel production domain using `backend/gcs-cors.json`.

Configure the Cloud Run service and migration job with the backend environment variables from `backend/.env.example`, using Secret Manager references for credentials. The migration job must have the database connection available. The Cloud Run service must be able to reach Cloud SQL and Redis (for example, through Direct VPC egress or a Serverless VPC Access connector). Give the runtime identities only the required database, Secret Manager, and bucket permissions. The identity configured by `GCS_SIGNING_SERVICE_ACCOUNT` also needs to allow the runtime identity to sign blobs.

Cloud Run is configured to listen on port `8000`, matching the current backend Docker image. The API must accept unauthenticated requests at the Cloud Run IAM layer because application requests are authenticated with Firebase tokens by FastAPI.

The API's `/metrics` endpoint is currently unauthenticated. Do not expose operational metrics publicly without restricting access (for example, with Cloud Armor or application-level authentication).

On the worker VM, create `/etc/genannotate/worker.env` with the backend variables required by the worker (including database, Redis/Celery, Firebase Admin, GCS, and signing-account settings). Keep it readable only by root. Ensure the VM service account has the corresponding Secret Manager, database/network, and bucket permissions. The deployment script replaces the running worker container but preserves this environment file.

## GitHub Actions configuration

Add these repository **Actions variables** under **Settings → Secrets and variables → Actions → Variables**:

| Variable | Example or meaning |
| --- | --- |
| `GCP_PROJECT_ID` | Google Cloud project ID |
| `GCP_REGION` | Cloud Run region |
| `GCP_ARTIFACT_REGISTRY_LOCATION` | Artifact Registry location, such as `us-central1` |
| `GCP_ARTIFACT_REGISTRY_REPOSITORY` | Existing Docker repository name |
| `GCP_CLOUD_RUN_API_SERVICE` | Existing Cloud Run API service name |
| `GCP_CLOUD_RUN_MIGRATION_JOB` | Existing Cloud Run migration job name |
| `GCP_GCE_WORKER_INSTANCE` | Compute Engine worker VM name |
| `GCP_GCE_WORKER_ZONE` | Worker VM zone |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Full Workload Identity Provider resource name |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | GitHub deployer service-account email |

Use Workload Identity Federation; do not create or store a service-account JSON key in GitHub. Restrict the provider condition to this repository and `refs/heads/main`. Grant the deployer service account Artifact Registry Writer, Cloud Run Admin, permission to act as the Cloud Run runtime service account, Compute OS Admin Login, and IAP Tunnel Resource Accessor. Enable the required IAM Credentials, Artifact Registry, Cloud Run, Compute Engine, and IAP APIs.

The deployer uses IAP and OS Login to copy `backend/deploy/deploy-worker.sh` to the VM and restart the worker with the image built for that commit. The deploy workflow runs only on pushes to `main` (or manual dispatch from `main`); pull requests run backend tests without Google Cloud credentials.

## Deployment sequence

1. Pull requests to `main` run backend unit tests and frontend lint/build checks.
2. A push to `main` that changes `backend/` runs the backend tests, pushes an immutable commit-tagged image to Artifact Registry, updates and executes the migration job, deploys the Cloud Run API, verifies its health and assignment routes, then updates the Celery worker.
3. A push to `main` that changes `frontend/` is built and deployed by Vercel.

The first production deployment requires the Google Cloud resources, IAM bindings, Vercel project, and environment variables above to exist. No cloud credentials or infrastructure are committed to this repository.
