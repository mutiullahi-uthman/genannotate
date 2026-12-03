import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/providers/AuthProvider";
import { getProjectGuidelines } from "@/services/guidelines";

export function projectGuidelinesQueryKey(projectId: string | undefined) {
  return ["project-guidelines", projectId] as const;
}

export function useProjectGuidelines() {
  const { activeProject } = useAuth();

  return useQuery({
    queryKey: projectGuidelinesQueryKey(activeProject?.id),
    queryFn: getProjectGuidelines,
    enabled: Boolean(activeProject?.id),
  });
}
