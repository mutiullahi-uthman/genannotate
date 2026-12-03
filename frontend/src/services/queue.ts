import { api } from "./api";

export type QueueRecord = {
  id: string;
  record_id: string;
  language: string;
  state: string;
};

export type QueueStats = {
  assigned: number;
  in_progress: number;
  submitted: number;
  returned: number;
  flagged: number;
};

export async function getQueue() {
  const response = await api.get<QueueRecord[]>("/queue");

  return response.data;
}

export async function getQueueStats() {
  const response = await api.get<QueueStats>(
    "/queue/my-stats"
  );

  return response.data;
}

export async function getNextRecord(): Promise<QueueRecord | null> {
  const response = await api.get<QueueRecord | null>("/queue/next");

  return response.data;
}

export async function startAnnotation(recordId: string) {
  const response = await api.post<QueueRecord | null>(
    `/queue/start/${recordId}`,
  );
  return response.data;
}