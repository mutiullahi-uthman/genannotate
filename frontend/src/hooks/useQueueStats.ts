import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/providers/AuthProvider";
import { getQueueStats } from "@/services/queue";

export function useQueueStats() {
  const { activeProject } = useAuth();

  return useQuery({
    queryKey: ["queue-stats", activeProject?.id],

    queryFn: getQueueStats,
    enabled: Boolean(activeProject?.id),
  });
}