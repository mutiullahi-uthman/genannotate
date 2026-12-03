import * as Sentry from "@sentry/nextjs";
import { scrubSentryEvent } from "./lib/sentry";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    stackFrameVariables: false,
    frameContextLines: 0,
    databaseQueryData: false,
    queues: false,
  },
  tracesSampleRate: 0,
  beforeSend: scrubSentryEvent,
});
