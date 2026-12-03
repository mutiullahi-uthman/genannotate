import { api } from "./api";
import type { Codebook } from "./codebooks";
import type { AnnotationConfiguration } from "./datasets";

export type WorkspaceRecord = {
  id: string;
  dataset_id: string;
  dataset_version_id: string;
  record_id: string;
  language: string;
  instrument: string;
  item_id: string;
  item_text: string | null;
  transcript: string;
  audio_link: string | null;
  state: string;
  dataset_version_label: string;
  codebook: Codebook | null;
  annotation_config: AnnotationConfiguration;
};

export async function getRecord(recordId: string) {
  const response = await api.get<WorkspaceRecord>(`/records/${recordId}`);
  return response.data;
}
