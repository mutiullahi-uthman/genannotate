"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import GuidelineAcknowledgementPanel from "@/components/guidelines/GuidelineAcknowledgementPanel";
import GuidelineContent from "@/components/guidelines/GuidelineContent";
import {
  projectGuidelinesQueryKey,
  useProjectGuidelines,
} from "@/hooks/useProjectGuidelines";
import { useAuth } from "@/providers/AuthProvider";
import {
  publishGuidelines,
  saveGuidelineDraft,
  type GuidelineVersion,
} from "@/services/guidelines";
import { PageSkeleton } from "@/components/ui/Skeleton";

const fieldClass =
  "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";

export default function GuidelinesPage() {
  const { profile } = useAuth();
  const guidelines = useProjectGuidelines();
  const isAdmin = profile?.role === "ADMIN";

  if (guidelines.isLoading) return <PageSkeleton />;

  if (guidelines.isError || !guidelines.data) {
    return (
      <p role="alert" className="surface-card p-5 text-red-700 dark:text-red-300">
        Project guidelines could not be loaded.
      </p>
    );
  }

  const current = guidelines.data.published;

  return (
    <div className="space-y-6">
      <header className="page-header">
        <h1 className="page-title">Project guidelines</h1>
        <p className="page-description">
          {isAdmin
            ? "Write and publish the instructions annotators will use for this project."
            : "Review the current instructions for annotating in this project."}
        </p>
      </header>

      <GuidelineAcknowledgementPanel guidelines={guidelines.data} />

      {isAdmin && guidelines.data.draft && (
        <GuidelineEditor
          key={guidelines.data.draft.id}
          draft={guidelines.data.draft}
          current={current}
        />
      )}

      {current ? (
        <section className="surface-card space-y-4 p-5 sm:p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Published version {current.version_number}
            </p>
            <h2 className="mt-1 text-lg font-semibold">Current instructions</h2>
            {current.published_at && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Published {new Date(current.published_at).toLocaleString()}
              </p>
            )}
          </div>
          <GuidelineContent content={current.content} />
          {guidelines.data.history.length > 1 && (
            <details className="border-t border-border pt-4">
              <summary className="cursor-pointer text-sm font-medium">
                Previous versions
              </summary>
              <div className="mt-4 space-y-5">
                {guidelines.data.history.slice(1).map((version) => (
                  <article
                    key={version.id}
                    className="space-y-3 rounded-xl bg-surface-muted p-4"
                  >
                    <h3 className="text-sm font-semibold">
                      Version {version.version_number}
                    </h3>
                    <GuidelineContent content={version.content} />
                  </article>
                ))}
              </div>
            </details>
          )}
        </section>
      ) : (
        <section className="surface-card p-5 sm:p-6">
          <h2 className="text-base font-semibold">No published guidelines yet</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {isAdmin
              ? "Complete the draft and publish it when it is ready for annotators."
              : "The project administrator has not published annotation instructions yet."}
          </p>
        </section>
      )}
    </div>
  );
}

function GuidelineEditor({
  draft,
  current,
}: {
  draft: GuidelineVersion;
  current: GuidelineVersion | null;
}) {
  const { activeProject } = useAuth();
  const queryClient = useQueryClient();
  const [content, setContent] = useState(draft.content);
  const invalidateGuidelines = () =>
    queryClient.invalidateQueries({
      queryKey: projectGuidelinesQueryKey(activeProject?.id),
    });

  const saveDraft = useMutation({
    mutationFn: () => saveGuidelineDraft(content),
    onSuccess: async () => {
      await invalidateGuidelines();
      toast.success("Guideline draft saved.");
    },
  });

  const publish = useMutation({
    mutationFn: async () => {
      if (content !== draft.content) {
        await saveGuidelineDraft(content);
      }
      return publishGuidelines();
    },
    onSuccess: async () => {
      await invalidateGuidelines();
      toast.success(
        "Guidelines published. Annotators must acknowledge the new version.",
      );
    },
  });

  const hasDraftChanges = content !== draft.content;
  const canPublish = Boolean(content.trim()) && content !== current?.content;

  return (
    <section className="surface-card space-y-4 p-5 sm:p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-100">
          Draft version {draft.version_number}
        </p>
        <h2 className="mt-1 text-lg font-semibold">Edit guidelines</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Use headings with # and bullet points with -. Publishing creates an
          immutable version and requires annotators to acknowledge it.
        </p>
      </div>
      <label className="block space-y-2 text-sm font-medium">
        <span className="sr-only">Guideline content</span>
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={20000}
          rows={18}
          className={`${fieldClass} min-h-80 resize-y font-mono leading-6`}
        />
        <span className="block text-right text-xs font-normal text-slate-500">
          {content.length.toLocaleString()} / 20,000
        </span>
      </label>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!hasDraftChanges || saveDraft.isPending}
          onClick={() => saveDraft.mutate()}
          className="button-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saveDraft.isPending ? "Saving..." : "Save draft"}
        </button>
        <button
          type="button"
          disabled={!canPublish || publish.isPending || saveDraft.isPending}
          onClick={() => publish.mutate()}
          className="button-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {publish.isPending ? "Publishing..." : "Publish guidelines"}
        </button>
      </div>
    </section>
  );
}
