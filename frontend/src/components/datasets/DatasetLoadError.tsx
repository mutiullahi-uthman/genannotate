"use client";

import axios from "axios";
import Link from "next/link";

type Props = {
  error: unknown;
  resource: "list" | "detail";
  onRetry: () => void;
};

export default function DatasetLoadError({
  error,
  resource,
  onRetry,
}: Props) {
  const isDatasetDetail = resource === "detail";
  const responseStatus = axios.isAxiosError(error)
    ? error.response?.status
    : undefined;
  const apiDetail = axios.isAxiosError(error)
    ? error.response?.data?.detail
    : null;

  let title = isDatasetDetail
    ? "Dataset details couldn’t be loaded"
    : "Datasets couldn’t be loaded";
  let message =
    "Please try again. If the problem continues, contact your project administrator.";

  if (responseStatus === 403) {
    title = isDatasetDetail
      ? "You don’t have access to this dataset"
      : "You don’t have access to datasets in this project";
    message =
      "Ask a project supervisor or administrator to check your access and the active project.";
  } else if (responseStatus === 404 && isDatasetDetail) {
    title = "This dataset isn’t available";
    message =
      "It may have been removed or may belong to another project. Check the active project, or ask a supervisor or administrator for help.";
  } else if (axios.isAxiosError(error) && !error.response) {
    title = "Couldn’t connect to the dataset service";
    message =
      "Check your internet connection and try again. Your work has not been changed.";
  } else if (responseStatus && responseStatus >= 500) {
    title = "The dataset service is temporarily unavailable";
    message = "Wait a moment and retry. Contact your project administrator if this continues.";
  } else if (typeof apiDetail === "string" && apiDetail !== "Dataset not found") {
    message = apiDetail;
  }

  return (
    <section
      role="alert"
      className="surface-card space-y-4 border-amber-300 p-5 dark:border-amber-800 sm:p-6"
    >
      <div>
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          {message}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {isDatasetDetail && (
          <Link href="/datasets" className="button-secondary">
            Back to datasets
          </Link>
        )}
        <button type="button" onClick={onRetry} className="button-primary">
          Retry
        </button>
      </div>
    </section>
  );
}
