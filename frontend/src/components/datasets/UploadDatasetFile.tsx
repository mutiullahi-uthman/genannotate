"use client";

import { useState } from "react";
import axios from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/services/api";

type UploadPhase = "preparing" | "uploading" | "starting";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const SUPPORTED_EXTENSIONS = [".csv", ".xlsx", ".json"];

function formatFileSize(bytes: number) {
  const unit = bytes < 1024 * 1024 ? "KB" : "MB";
  const amount = bytes / (unit === "KB" ? 1024 : 1024 * 1024);
  return `${new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 1,
  }).format(amount)} ${unit}`;
}

function getFileExtension(fileName: string) {
  const extensionStart = fileName.lastIndexOf(".");
  return extensionStart > 0
    ? fileName.slice(extensionStart).toLowerCase()
    : "";
}

function getFileSelectionError(file: File) {
  const extension = getFileExtension(file.name);
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    return `"${file.name}" has an unsupported format. Choose a .csv, .xlsx, or .json file, or export it to one of those formats.`;
  }
  if (file.size === 0) {
    return `"${file.name}" is empty. Add records to the file, then select it again.`;
  }
  if (file.size > MAX_FILE_SIZE) {
    return `"${file.name}" is ${formatFileSize(file.size)}; the maximum is 50 MB. Choose a smaller file or split it into smaller files.`;
  }
  return null;
}

function formatApiErrorDetail(detail: unknown) {
  if (typeof detail === "string") {
    return detail;
  }
  if (!Array.isArray(detail)) {
    return null;
  }

  const messages = detail.flatMap((item) => {
    if (!item || typeof item !== "object" || !("msg" in item)) {
      return [];
    }
    const message = typeof item.msg === "string" ? item.msg : null;
    if (!message) {
      return [];
    }
    const location =
      "loc" in item && Array.isArray(item.loc)
        ? item.loc
            .filter(
              (part: unknown): part is string | number =>
                typeof part === "string" || typeof part === "number",
            )
            .join(".")
        : "";
    return [location ? `${location}: ${message}` : message];
  });

  return messages.length ? messages.join("\n") : null;
}

export default function UploadDatasetFile({
  datasetId,
}: {
  datasetId: string;
}) {
  const [file, setFile] =
    useState<File | null>(null);
  const [uploadPhase, setUploadPhase] = useState<UploadPhase | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const fileSelectionError = file ? getFileSelectionError(file) : null;

  async function upload() {
    if (!file || uploadPhase || fileSelectionError) return;

    setUploadPhase("preparing");
    setUploadProgress(null);
    setUploadedBytes(0);
    setErrorMessage(null);
    try {
      const extension = getFileExtension(file.name);
      const contentType =
        file.type ||
        (extension === ".csv"
          ? "text/csv"
          : extension === ".xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/json");
      const uploadIntent = await api.post<{
        dataset_file_id: string;
        upload_url: string;
        content_type: string;
      }>(
        `/uploads/datasets/${datasetId}/signed-url`,
        {
          file_name: file.name,
          content_type: contentType,
          file_size: file.size,
        },
      );
      setUploadPhase("uploading");
      await axios.put(
        uploadIntent.data.upload_url,
        file,
        {
          headers: { "Content-Type": uploadIntent.data.content_type },
          onUploadProgress: (event) => {
            setUploadedBytes(event.loaded);
            setUploadProgress(
              event.total
                ? Math.min(100, Math.round((event.loaded / event.total) * 100))
                : null,
            );
          },
        },
      );
      setUploadPhase("starting");
      const uploadResponse = await api.post<{ id: string }>(
        "/uploads/complete",
        { dataset_file_id: uploadIntent.data.dataset_file_id },
      );
      const jobResponse = await api.post<{ job_id: string }>(
        `/imports/datasets/${datasetId}/files/${uploadResponse.data.id}`,
      );
      await api.post(`/imports/${jobResponse.data.job_id}/execute`);
      await queryClient.invalidateQueries({
        queryKey: ["imports", datasetId],
      });
      setFile(null);
      toast.success("Import started. Progress will update automatically.");
    } catch (error) {
      await queryClient.invalidateQueries({
        queryKey: ["imports", datasetId],
      });
      const detail = axios.isAxiosError(error)
        ? error.response?.data?.detail
        : null;
      const message = formatApiErrorDetail(detail) ??
        (error instanceof Error
          ? error.message
          : "Upload or import failed. Please try again.");
      setErrorMessage(message);
    } finally {
      setUploadPhase(null);
      setUploadProgress(null);
      setUploadedBytes(0);
    }
  }

  const phaseLabel =
    uploadPhase === "preparing"
      ? "Preparing secure upload…"
      : uploadPhase === "uploading"
        ? "Uploading file to storage…"
        : uploadPhase === "starting"
          ? "Starting validation and import…"
          : null;

  return (
    <section className="surface-card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-base font-semibold">Upload source file</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          CSV, XLSX, or JSON files up to 50 MB. Upload time depends on file
          size and connection speed; validation runs in the background.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="file"
          accept=".csv,.xlsx,.json"
          disabled={uploadPhase !== null}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setErrorMessage(null);
          }}
          className="min-h-11 w-full min-w-0 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-700 dark:file:text-brand-100 sm:flex-1"
        />

        <button
          type="button"
          onClick={upload}
          disabled={!file || fileSelectionError !== null || uploadPhase !== null}
          className="button-primary w-full sm:w-auto"
        >
          {uploadPhase === "uploading" && uploadProgress !== null
            ? `Uploading ${uploadProgress}%`
            : uploadPhase === "preparing"
              ? "Preparing…"
              : uploadPhase === "starting"
                ? "Starting…"
                : "Upload and import"}
        </button>
      </div>
      {uploadPhase && (
        <div className="space-y-2" role="status" aria-live="polite">
          <div className="flex flex-wrap justify-between gap-x-4 text-sm text-slate-600 dark:text-slate-300">
            <span>{phaseLabel}</span>
            {uploadPhase === "uploading" && uploadProgress !== null && file && (
              <span>
                {uploadProgress}% · {formatFileSize(uploadedBytes)} of{" "}
                {formatFileSize(file.size)}
              </span>
            )}
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-surface-muted"
            role="progressbar"
            aria-label={phaseLabel ?? "Upload progress"}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={
              uploadPhase === "uploading"
                ? uploadProgress ?? undefined
                : undefined
            }
          >
            <div
              className={`h-full rounded-full bg-brand-600 transition-[width] ${
                uploadPhase === "uploading" && uploadProgress !== null
                  ? ""
                  : "w-1/3 animate-pulse"
              }`}
              style={
                uploadPhase === "uploading" && uploadProgress !== null
                  ? { width: `${uploadProgress}%` }
                  : undefined
              }
            />
          </div>
        </div>
      )}
      {(fileSelectionError || errorMessage) && (
        <p role="alert" className="whitespace-pre-wrap rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {fileSelectionError || errorMessage}
        </p>
      )}
    </section>
  );
}