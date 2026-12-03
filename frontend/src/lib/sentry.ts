type ScrubbableEvent = {
  user?: unknown;
  extra?: unknown;
  message?: unknown;
  logentry?: unknown;
  transaction?: unknown;
  request?: {
    url?: string;
    query_string?: unknown;
    data?: unknown;
    headers?: unknown;
    cookies?: unknown;
    env?: unknown;
  };
  breadcrumbs?: Array<{
    message?: unknown;
    data?: unknown;
  }>;
  exception?: {
    values?: Array<{
      value?: unknown;
    }>;
  };
};

export function scrubSentryEvent<T extends ScrubbableEvent>(event: T): T {
  delete event.user;
  delete event.extra;
  delete event.message;
  delete event.logentry;
  delete event.transaction;

  if (event.request) {
    delete event.request.url;
    delete event.request.query_string;
    delete event.request.data;
    delete event.request.headers;
    delete event.request.cookies;
    delete event.request.env;
  }

  for (const breadcrumb of event.breadcrumbs ?? []) {
    delete breadcrumb.message;
    delete breadcrumb.data;
  }

  for (const exception of event.exception?.values ?? []) {
    delete exception.value;
  }

  return event;
}
