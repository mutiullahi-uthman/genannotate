import { api } from "@/services/api";

export type ImportJob = {
  id: string;
  number: number;
  file_name: string;
  uploaded_by: string | null;
  status:
    | "PENDING"
    | "QUEUED"
    | "VALIDATING"
    | "VALIDATION_FAILED"
    | "VALIDATED"
    | "IMPORTING"
    | "COMPLETED"
    | "FAILED";
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  error_message: string | null;
};

export async function getDatasetImportJobs(datasetId: string) {
  const response = await api.get<ImportJob[]>(
    `/imports/datasets/${datasetId}`,
  );
  return response.data;
}

export async function deleteImportJob(jobId: string) {
  await api.delete(`/imports/${jobId}`);
}
