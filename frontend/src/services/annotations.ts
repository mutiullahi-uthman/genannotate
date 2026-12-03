import { api } from "./api";

export type AnnotationPayload = {
  record_id: string;
  construct?: string | null;
  evidence_span?: string | null;
  evidence_start?: number | null;
  evidence_end?: number | null;
  frequency?: string | null;
  cultural_flag?: string | null;
  cultural_note?: string | null;
  risk_level?: string | null;
  risk_rationale?: string | null;
};

export type AnnotationResponse = AnnotationPayload & {
  id: string;
  annotator_id: string;
  status: string;
  created_at: string;
  updated_at: string;
};

export type AnnotationSubmitPayload = AnnotationPayload & {
  construct: string;
  evidence_span: string;
  frequency: string;
  risk_level: string;
};

export async function saveDraft(
  payload: AnnotationPayload,
) {
  const response = await api.post<AnnotationResponse>(
    "/annotations/draft",
    payload
  );

  return response.data;
}

export async function submitAnnotation(
  payload: AnnotationSubmitPayload,
) {
  const response = await api.post<AnnotationResponse>(
    "/annotations/submit",
    payload
  );

  return response.data;
}

export async function getAnnotation(recordId: string) {
  const response = await api.get<AnnotationResponse | null>(
    `/annotations/${recordId}`,
  );
  return response.data;
}

export async function flagRecord(recordId: string, reason: string) {
  const response = await api.post<{ status: string }>("/annotations/flag", {
    record_id: recordId,
    reason,
  });
  return response.data;
}