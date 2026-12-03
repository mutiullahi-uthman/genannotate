import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/providers/AuthProvider";
import { getQueue } from "@/services/queue";

export function useQueue() {
  const { activeProject } = useAuth();

  return useQuery({
    queryKey: ["queue", activeProject?.id],
    queryFn: getQueue,
    enabled: Boolean(activeProject?.id),
  });
}