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
- A Cloud SQL for PostgreSQL instance.
- A Compute Engine VM for the Celery worker. Install Docker and the Google Cloud CLI, enable OS Login, and allow IAP TCP forwarding. The VM service account needs Artifact Registry Reader access to pull the image.
- A private Cloud Storage bucket for dataset files and exports. Configure its CORS policy for the Vercel production domain using `backend/gcs-cors.json`.

Configure the Cloud Run service and migration job with the backend environment variables from `backend/.env.example`, using Secret Manager references for credentials. The migration job must have the database connection available. The Cloud Run service must be able to reach Cloud SQL and Redis (for example, through Direct VPC egress or a Serverless VPC Access connector). Give the runtime identities only the required database, Secret Manager, and bucket permissions. The identity configured by `GCS_SIGNING_SERVICE_ACCOUNT` also needs to allow the runtime identity to sign blobs.

### Low-cost Redis on the worker VM

The backend deployment runs Redis as a separate Docker container on the existing worker VM; it does not provision Memorystore. The first deployment requires the VM to have Docker installed and this root-readable configuration file:

`/etc/genannotate/redis.env`

```dotenv
REDIS_INTERNAL_IP=YOUR_VM_STATIC_INTERNAL_IP
REDIS_PASSWORD=YOUR_LONG_URL_SAFE_PASSWORD
```

Reserve a static internal IP for the worker VM so Cloud Run's Redis URLs remain stable. Create the file as root and restrict it to root (`chmod 600`). The workflow starts Redis before running migrations. Redis stores its data in `/var/lib/genannotate/redis` and listens only on the VM's internal IP. The workflow leaves the Redis container running while replacing the Celery worker.

Set `REDIS_URL`, `CELERY_BROKER_URL`, and `CELERY_RESULT_BACKEND` in the worker's `/etc/genannotate/worker.env` and in both the Cloud Run API service and migration job. Store the Cloud Run values as Secret Manager secrets and grant the respective runtime service accounts access:

```text
REDIS_URL=redis://:<PASSWORD>@<VM_INTERNAL_IP>:6379/0
CELERY_BROKER_URL=redis://:<PASSWORD>@<VM_INTERNAL_IP>:6379/1
CELERY_RESULT_BACKEND=redis://:<PASSWORD>@<VM_INTERNAL_IP>:6379/2
```

Replace the placeholders with the same password and IP from `redis.env`; use a URL-safe password or percent-encode special characters. Configure both Cloud Run resources for Direct VPC egress using the worker VM's VPC and a subnet in `europe-west1`, with egress set to private ranges only. Add a VPC firewall ingress rule allowing TCP `6379` from that Cloud Run subnet to the worker VM only. Do not expose Redis through a public IP or public firewall rule. Direct VPC egress avoids a continuously running Serverless VPC Access connector, but network traffic can still incur charges.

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

For a copyable checklist, create one GitHub Actions variable for each line below. Replace every `REPLACE_WITH_...` value with the matching value from your Google Cloud resources. The project ID, Cloud Run region, and API service name below match the Cloud Run URL currently used by this project; verify them in Google Cloud if those resources have changed.

```dotenv
GCP_PROJECT_ID=ornate-spring-478316-k7
GCP_REGION=europe-west1
GCP_ARTIFACT_REGISTRY_LOCATION=REPLACE_WITH_ARTIFACT_REGISTRY_LOCATION
GCP_ARTIFACT_REGISTRY_REPOSITORY=REPLACE_WITH_ARTIFACT_REGISTRY_REPOSITORY
GCP_CLOUD_RUN_API_SERVICE=genannotate-git
GCP_CLOUD_RUN_MIGRATION_JOB=REPLACE_WITH_CLOUD_RUN_MIGRATION_JOB_NAME
GCP_GCE_WORKER_INSTANCE=REPLACE_WITH_WORKER_VM_NAME
GCP_GCE_WORKER_ZONE=REPLACE_WITH_WORKER_VM_ZONE
GCP_WORKLOAD_IDENTITY_PROVIDER=projects/REPLACE_WITH_PROJECT_NUMBER/locations/global/workloadIdentityPools/REPLACE_WITH_POOL_ID/providers/REPLACE_WITH_PROVIDER_ID
GCP_DEPLOY_SERVICE_ACCOUNT=REPLACE_WITH_DEPLOYER_SERVICE_ACCOUNT_EMAIL
```

In GitHub, add them under **Settings → Secrets and variables → Actions → Variables**. Use the text before `=` as the variable name and the text after `=` as its value. Do not add the `REPLACE_WITH_...` placeholders unchanged.

Use Workload Identity Federation; do not create or store a service-account JSON key in GitHub. Restrict the provider condition to this repository and `refs/heads/main`. Grant the deployer service account Artifact Registry Writer, Cloud Run Admin, permission to act as the Cloud Run runtime service account, Compute OS Admin Login, and IAP Tunnel Resource Accessor. Enable the required IAM Credentials, Artifact Registry, Cloud Run, Compute Engine, and IAP APIs.

The deployer uses IAP and OS Login to copy `backend/deploy/deploy-redis.sh` and `backend/deploy/deploy-worker.sh` to the VM. The Redis script runs before migrations and starts a persistent Redis container if it is not already running; the worker script then replaces only the Celery worker container. The deploy workflow runs only on pushes to `main` (or manual dispatch from `main`); pull requests run backend tests without Google Cloud credentials.

## Deployment sequence

1. Pull requests to `main` run backend unit tests and frontend lint/build checks.
2. A push to `main` that changes `backend/` runs the backend tests, pushes an immutable commit-tagged image to Artifact Registry, updates and executes the migration job, deploys the Cloud Run API, verifies its health and assignment routes, then updates the Celery worker.
3. A push to `main` that changes `frontend/` is built and deployed by Vercel.

The first production deployment requires the Google Cloud resources, IAM bindings, Vercel project, and environment variables above to exist. No cloud credentials or infrastructure are committed to this repository.
