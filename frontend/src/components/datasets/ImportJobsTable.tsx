import DataTable, {
  type DataTableColumn,
} from "@/components/ui/DataTable";
import { useDatasetImportJobs } from "@/hooks/useDatasetImportJobs";
import { deleteImportJob, type ImportJob } from "@/services/imports";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export default function ImportJobsTable({
  datasetId,
  canDelete = false,
}: {
  datasetId: string;
  canDelete?: boolean;
}) {
  const { data: jobs, isLoading, isError } =
    useDatasetImportJobs(datasetId);
  const queryClient = useQueryClient();
  const deleteMutation = useMutation({
    mutationFn: deleteImportJob,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["imports", datasetId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["dataset", datasetId],
      });
      await queryClient.invalidateQueries({ queryKey: ["datasets"] });
      toast.success("Import deleted.");
    },
  });

  const columns: DataTableColumn<ImportJob>[] = [
    {
      key: "number",
      header: "Job",
      render: (job) => `#${job.number}`,
    },
    {
      key: "file_name",
      header: "Source file",
      render: (job) => job.file_name,
    },
    {
      key: "uploaded_by",
      header: "Uploaded / imported by",
      render: (job) => job.uploaded_by ?? "Unknown uploader",
    },
    {
      key: "status",
      header: "Status",
      render: (job) => (
        <div>
          <span className="inline-flex items-center gap-2">
            {["PENDING", "QUEUED", "VALIDATING", "IMPORTING"].includes(
              job.status,
            ) && (
              <span className="h-2 w-2 animate-pulse rounded-full bg-brand-600" />
            )}
            {job.status.replaceAll("_", " ")}
          </span>
          {job.error_message && (
            <div
              role="alert"
              className="mt-2 max-h-40 max-w-md overflow-y-auto rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              {job.status === "VALIDATION_FAILED" && (
                <p className="mb-2 font-semibold">
                  Correct these issues in the source file, then upload it again:
                </p>
              )}
              <ul className="list-inside list-disc space-y-1 whitespace-pre-wrap">
                {job.error_message.split("\n").map((message, index) => (
                  <li key={`${index}-${message}`}>{message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "progress",
      header: "Progress",
      render: (job) => {
        const active = [
          "PENDING",
          "QUEUED",
          "VALIDATING",
          "IMPORTING",
        ].includes(job.status);
        const complete = job.status === "COMPLETED";
        const progressLabel =
          job.status === "QUEUED"
            ? job.total_rows
              ? `${job.valid_rows.toLocaleString()} of ${job.total_rows.toLocaleString()} rows validated · Waiting for worker`
              : "Waiting for an import worker"
            : job.status === "VALIDATING"
              ? "Validating source file"
              : job.status === "IMPORTING"
                ? "Importing records"
                : job.status === "PENDING"
                  ? "Preparing import"
                  : complete
                    ? `${job.total_rows.toLocaleString()} rows imported`
                    : job.status === "VALIDATION_FAILED"
                      ? "Validation failed"
                      : job.status === "FAILED"
                        ? "Import failed"
                        : "Ready to import";
        return (
          <div className="min-w-32">
            {(active || complete) && (
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
                role="progressbar"
                aria-label={`${job.status.toLowerCase()} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={complete ? 100 : undefined}
              >
                <div
                  className={`h-full rounded-full bg-brand-600 ${
                    active ? "w-1/3 animate-pulse" : "w-full"
                  }`}
                />
              </div>
            )}
            <p className="mt-1 text-xs text-slate-500">{progressLabel}</p>
          </div>
        );
      },
    },
  ];

  if (canDelete) {
    columns.push({
      key: "actions",
      header: "Actions",
      render: (job) => {
        const canDeleteJob = ![
          "QUEUED",
          "VALIDATING",
          "IMPORTING",
        ].includes(job.status);
        if (!canDeleteJob) {
          return null;
        }

        const confirmation = job.status === "COMPLETED"
          ? "Delete this imported version, its records, and its source upload? The dataset and its other versions will remain. Versions with annotation or review work cannot be deleted."
          : "Delete this unsuccessful or incomplete upload from history and its source file?";

        return (
          <button
            type="button"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (
                window.confirm(confirmation)
              ) {
                deleteMutation.mutate(job.id);
              }
            }}
            className="button-secondary"
          >
            Delete
          </button>
        );
      },
    });
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">Import jobs</h2>
        <p className="text-sm text-slate-500">
          Active imports refresh automatically every two seconds. Delete a
          failed upload or remove a duplicate imported version here; the dataset
          and its other versions are kept.
        </p>
      </div>
      <DataTable
        rows={jobs}
        columns={columns}
        rowKey={(job) => job.id}
        isLoading={isLoading}
        hasError={isError}
        emptyMessage="No import jobs for this dataset."
      />
    </section>
  );
}