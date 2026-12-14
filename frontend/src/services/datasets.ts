import { api } from "./api";

export type Dataset = {
  id: string;
  name: string;
  status: string;
  language_coverage: string[];
  created_by_id: string;
  created_at: string;
  updated_at: string;
  latest_version: DatasetVersion | null;
  versions: DatasetVersion[];
};

export type DatasetVersion = {
  id: string;
  version_number: number;
  label: string;
  imported_at: string;
  codebook_id: string | null;
  annotation_config: AnnotationConfiguration;
};

export type AnnotationOption = {
  value: string;
  label: string;
  guidance: string | null;
  requires_note: boolean;
  requires_review: boolean;
};

export type AnnotationConfiguration = {
  frequency_options: AnnotationOption[];
  cultural_flag_options: AnnotationOption[];
  risk_options: AnnotationOption[];
};

export async function getDatasets() {
  const response = await api.get<Dataset[]>("/datasets");

  return response.data;
}

export async function getDataset(
  datasetId: string
) {
  const response = await api.get<Dataset>(
    `/datasets/${datasetId}`
  );

  return response.data;
}

export async function createDataset(
  payload: {
    name: string;
    language_coverage: string[];
  }
) {
  const response = await api.post<Dataset>(
    "/datasets",
    payload
  );

  return response.data;
}

export async function deleteDataset(datasetId: string) {
  await api.delete(`/datasets/${datasetId}`);
}

export async function updateDatasetVersionAnnotationConfig({
  datasetId,
  versionId,
  ...payload
}: {
  datasetId: string;
  versionId: string;
  codebook_id: string | null;
  frequency_options: AnnotationOption[];
  cultural_flag_options: AnnotationOption[];
  risk_options: AnnotationOption[];
}) {
  const response = await api.put<DatasetVersion>(
    `/datasets/${datasetId}/versions/${versionId}/annotation-config`,
    payload,
  );
  return response.data;
}