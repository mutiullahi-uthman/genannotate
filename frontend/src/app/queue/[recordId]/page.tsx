"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";

import AnnotationForm, {
  type AnnotationFormHandle,
} from "@/components/annotations/AnnotationForm";
import TranscriptPanel, {
  type EvidenceSelection,
} from "@/components/annotations/TranscriptPanel";
import WorkspacePanel from "@/components/annotations/WorkspacePanel";
import GuidelineAcknowledgementPanel from "@/components/guidelines/GuidelineAcknowledgementPanel";
import { useProjectGuidelines } from "@/hooks/useProjectGuidelines";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { getAnnotation } from "@/services/annotations";
import { getRecord } from "@/services/records";

export default function AnnotationWorkspacePage() {
  const params = useParams();
  const recordId = params.recordId as string;
  const workspaceRef = useRef<HTMLDivElement>(null);
  const annotationFormRef = useRef<AnnotationFormHandle>(null);
  const [evidenceOverride, setEvidenceOverride] = useState<{
    recordId: string;
    span: string;
    start: number | null;
    end: number | null;
  } | null>(null);
  const [layoutResetToken, setLayoutResetToken] = useState(0);
  const [leftPanelRatio, setLeftPanelRatio] = useState(() => {
    if (typeof window === "undefined") return 56;
    const savedRatio = Number(
      window.localStorage.getItem("annotation-workspace-left-ratio"),
    );
    return Number.isFinite(savedRatio) && savedRatio >= 35 && savedRatio <= 65
      ? savedRatio
      : 56;
  });
  const guidelines = useProjectGuidelines();
  const canOpenRecord =
    guidelines.isSuccess &&
    (!guidelines.data.published || guidelines.data.acknowledged);
  const recordQuery = useQuery({
    queryKey: ["record", recordId],
    queryFn: () => getRecord(recordId),
    enabled: Boolean(recordId) && canOpenRecord,
  });
  const { data: record, isLoading, isError } = recordQuery;
  const annotationQuery = useQuery({
    queryKey: ["annotation", recordId],
    queryFn: () => getAnnotation(recordId),
    enabled: Boolean(record) && canOpenRecord,
  });
  const updateEvidencePreview = useCallback(
    (span: string, start: number | null, end: number | null) => {
      setEvidenceOverride({ recordId, span, start, end });
    },
    [recordId],
  );
  const useEvidenceSelection = useCallback((selection: EvidenceSelection) => {
    annotationFormRef.current?.setEvidence(selection);
  }, []);
  const evidencePreview =
    evidenceOverride?.recordId === recordId
      ? evidenceOverride
      : {
          recordId,
          span: annotationQuery.data?.evidence_span ?? "",
          start: annotationQuery.data?.evidence_start ?? null,
          end: annotationQuery.data?.evidence_end ?? null,
        };
  const recordErrorDetail = axios.isAxiosError(recordQuery.error)
    ? recordQuery.error.response?.data?.detail
    : null;

  useEffect(() => {
    window.localStorage.setItem(
      "annotation-workspace-left-ratio",
      String(leftPanelRatio),
    );
  }, [leftPanelRatio]);

  if (
    guidelines.isLoading ||
    (canOpenRecord && (isLoading || Boolean(record && annotationQuery.isLoading)))
  ) {
    return <PageSkeleton />;
  }
  if (guidelines.isError || !guidelines.data) {
    return (
      <p role="alert" className="surface-card p-5 text-red-700 dark:text-red-300">
        Project guidelines could not be checked. Annotation is unavailable until they can be loaded.
      </p>
    );
  }
  if (guidelines.data.published && !guidelines.data.acknowledged) {
    return (
      <GuidelineAcknowledgementPanel guidelines={guidelines.data} />
    );
  }
  if (isError || !record) {
    return (
      <p role="alert" className="surface-card p-5 text-red-700 dark:text-red-300">
        {typeof recordErrorDetail === "string"
          ? recordErrorDetail
          : "This record could not be loaded or is not assigned to your account."}
      </p>
    );
  }
  if (annotationQuery.isError) {
    return (
      <p role="alert" className="surface-card p-5 text-red-700 dark:text-red-300">
        The saved annotation could not be loaded. Retry before editing to avoid
        overwriting existing work.
        <button
          type="button"
          onClick={() => void annotationQuery.refetch()}
          className="ml-2 underline"
        >
          Retry
        </button>
      </p>
    );
  }

  function resizePanel(event: PointerEvent<HTMLButtonElement>) {
    const bounds = workspaceRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width === 0) return;
    const ratio = ((event.clientX - bounds.left) / bounds.width) * 100;
    setLeftPanelRatio(Math.min(65, Math.max(35, ratio)));
  }

  const workspaceStyle = {
    "--workspace-left": `${leftPanelRatio}fr`,
    "--workspace-right": `${100 - leftPanelRatio}fr`,
  } as CSSProperties;

  return (
    <div className="space-y-4">
      <header className="page-header">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="page-title">{record.record_id}</h1>
            <p className="page-description">
              {record.dataset_version_label} <span aria-hidden="true">·</span>{" "}
              {record.language} <span aria-hidden="true">·</span>{" "}
              {record.instrument} <span aria-hidden="true">·</span> Item{" "}
              {record.item_id}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLeftPanelRatio(56);
              window.localStorage.removeItem("annotation-panel-record-details");
              window.localStorage.removeItem("annotation-panel-transcript");
              window.localStorage.removeItem("annotation-panel-codebook");
              setLayoutResetToken((token) => token + 1);
            }}
            className="button-secondary"
          >
            Reset workspace layout
          </button>
        </div>
      </header>
      <WorkspacePanel
        key={`record-details-${layoutResetToken}`}
        panelKey="record-details"
        title="Record details"
      >
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase text-slate-500">Record ID</dt>
            <dd className="mt-1 font-medium">{record.record_id}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-500">Dataset version</dt>
            <dd className="mt-1">{record.dataset_version_label}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-500">Current state</dt>
            <dd className="mt-1">{record.state.replaceAll("_", " ")}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-500">Language</dt>
            <dd className="mt-1">{record.language}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-500">Instrument</dt>
            <dd className="mt-1">{record.instrument}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-500">Item ID</dt>
            <dd className="mt-1">{record.item_id}</dd>
          </div>
        </dl>
      </WorkspacePanel>
      <div
        ref={workspaceRef}
        className="annotation-workspace grid min-h-[65vh] gap-4"
        style={workspaceStyle}
      >
        <WorkspacePanel
          key={`transcript-${layoutResetToken}`}
          panelKey="transcript"
          title="Transcript"
        >
          <TranscriptPanel
            transcript={record.transcript}
            itemText={record.item_text}
            audioLink={record.audio_link}
            evidenceSpan={evidencePreview.span}
            evidenceStart={evidencePreview.start}
            evidenceEnd={evidencePreview.end}
            onUseEvidence={useEvidenceSelection}
          />
        </WorkspacePanel>
        <button
          type="button"
          role="separator"
          aria-label="Resize transcript and annotation panels"
          aria-orientation="vertical"
          aria-valuemin={35}
          aria-valuemax={65}
          aria-valuenow={Math.round(leftPanelRatio)}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            resizePanel(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              resizePanel(event);
            }
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              setLeftPanelRatio((ratio) => Math.max(35, ratio - 2));
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              setLeftPanelRatio((ratio) => Math.min(65, ratio + 2));
            }
          }}
          className="workspace-resize-handle"
        />
        <div className="min-w-0 space-y-4">
          <WorkspacePanel
            key={`codebook-${layoutResetToken}`}
            panelKey="codebook"
            title={`Codebook${record.codebook ? ` · ${record.codebook.name} v${record.codebook.version}` : ""}`}
          >
            {record.codebook?.status === "PUBLISHED" ? (
              <div className="space-y-4">
                {record.codebook.labels.map((label) => (
                  <article
                    key={label.id}
                    className="border-b border-border pb-4 last:border-b-0 last:pb-0"
                  >
                    <h3 className="font-semibold">{label.label_name}</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
                      {label.definition}
                    </p>
                    {label.inclusion_guidance && (
                      <p className="mt-2 text-sm">
                        <span className="font-medium">Include: </span>
                        {label.inclusion_guidance}
                      </p>
                    )}
                    {label.exclusion_guidance && (
                      <p className="mt-2 text-sm">
                        <span className="font-medium">Exclude: </span>
                        {label.exclusion_guidance}
                      </p>
                    )}
                    {label.examples && (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                        <span className="font-medium">Examples: </span>
                        {label.examples}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-sm text-amber-800 dark:text-amber-200">
                No published codebook is assigned to this dataset version.
                Ask a dataset administrator to complete the annotation setup.
              </p>
            )}
          </WorkspacePanel>
          <AnnotationForm
            key={record.id}
            ref={annotationFormRef}
            record={record}
            initialAnnotation={annotationQuery.data ?? null}
            onEvidenceChange={updateEvidencePreview}
          />
        </div>
      </div>
    </div>
  );
}