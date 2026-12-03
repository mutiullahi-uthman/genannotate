import { api } from "@/services/api";

export type GuidelineVersion = {
  id: string;
  version_number: number;
  content: string;
  status: "DRAFT" | "PUBLISHED";
  created_at: string;
  published_at: string | null;
};

export type ProjectGuidelines = {
  published: GuidelineVersion | null;
  draft: GuidelineVersion | null;
  history: GuidelineVersion[];
  acknowledged: boolean;
};

export async function getProjectGuidelines() {
  const response = await api.get<ProjectGuidelines>("/guidelines");
  return response.data;
}

export async function saveGuidelineDraft(content: string) {
  const response = await api.put<GuidelineVersion>("/guidelines/draft", {
    content,
  });
  return response.data;
}

export async function publishGuidelines() {
  const response = await api.post<GuidelineVersion>("/guidelines/publish");
  return response.data;
}

export async function acknowledgeGuidelines() {
  const response = await api.post("/guidelines/acknowledge");
  return response.data;
}
