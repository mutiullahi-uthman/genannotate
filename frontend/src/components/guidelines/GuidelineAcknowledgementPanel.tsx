"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { projectGuidelinesQueryKey } from "@/hooks/useProjectGuidelines";
import { useAuth } from "@/providers/AuthProvider";
import {
  acknowledgeGuidelines,
  type ProjectGuidelines,
} from "@/services/guidelines";
import GuidelineContent from "@/components/guidelines/GuidelineContent";

export default function GuidelineAcknowledgementPanel({
  guidelines,
}: {
  guidelines: ProjectGuidelines;
}) {
  const { activeProject } = useAuth();
  const queryClient = useQueryClient();
  const [hasRead, setHasRead] = useState(false);
  const published = guidelines.published;
  const acknowledgement = useMutation({
    mutationFn: acknowledgeGuidelines,
    onSuccess: async () => {
      setHasRead(false);
      await queryClient.invalidateQueries({
        queryKey: projectGuidelinesQueryKey(activeProject?.id),
      });
    },
  });

  if (!published || guidelines.acknowledged) return null;

  return (
    <section
      aria-labelledby="guideline-acknowledgement-title"
      className="surface-card space-y-5 border-amber-300 p-5 dark:border-amber-800 sm:p-6"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
          Version {published.version_number}
        </p>
        <h2
          id="guideline-acknowledgement-title"
          className="mt-1 text-lg font-semibold"
        >
          Review project guidelines before annotating
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Acknowledgement is required for this version. You’ll be asked again
          if the guidelines are updated.
        </p>
      </div>

      <div className="max-h-[50vh] overflow-y-auto rounded-xl bg-surface-muted p-4">
        <GuidelineContent content={published.content} />
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={hasRead}
          onChange={(event) => setHasRead(event.target.checked)}
          className="mt-1 size-4 accent-brand-600"
        />
        <span>I have read and understand these project guidelines.</span>
      </label>

      <button
        type="button"
        disabled={!hasRead || acknowledgement.isPending}
        onClick={() => acknowledgement.mutate()}
        className="button-primary disabled:cursor-not-allowed disabled:opacity-50"
      >
        {acknowledgement.isPending ? "Saving..." : "Acknowledge guidelines"}
      </button>
    </section>
  );
}
