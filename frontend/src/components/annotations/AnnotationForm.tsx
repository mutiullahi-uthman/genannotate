"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ForwardedRef,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { toast } from "sonner";

import {
  flagRecord,
  saveDraft,
  submitAnnotation,
  type AnnotationPayload,
  type AnnotationResponse,
} from "@/services/annotations";
import { getNextRecord, startAnnotation } from "@/services/queue";
import type { WorkspaceRecord } from "@/services/records";
import type { AnnotationOption } from "@/services/datasets";
import type { EvidenceSelection } from "@/components/annotations/TranscriptPanel";

type DraftFields = {
  construct: string;
  evidence_span: string;
  evidence_start: number | null;
  evidence_end: number | null;
  frequency: string;
  cultural_flag: string;
  cultural_note: string;
  risk_level: string;
  risk_rationale: string;
};

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

const emptyDraft: DraftFields = {
  construct: "",
  evidence_span: "",
  evidence_start: null,
  evidence_end: null,
  frequency: "",
  cultural_flag: "",
  cultural_note: "",
  risk_level: "",
  risk_rationale: "",
};

function fieldsFromAnnotation(
  annotation: AnnotationResponse | null,
): DraftFields {
  if (!annotation) return { ...emptyDraft };
  return {
    construct: annotation.construct ?? "",
    evidence_span: annotation.evidence_span ?? "",
    evidence_start: annotation.evidence_start ?? null,
    evidence_end: annotation.evidence_end ?? null,
    frequency: annotation.frequency ?? "",
    cultural_flag: annotation.cultural_flag ?? "",
    cultural_note: annotation.cultural_note ?? "",
    risk_level: annotation.risk_level ?? "",
    risk_rationale: annotation.risk_rationale ?? "",
  };
}

function payloadFromFields(recordId: string, fields: DraftFields): AnnotationPayload {
  return {
    record_id: recordId,
    construct: fields.construct.trim() || null,
    evidence_span: fields.evidence_span.trim() || null,
    evidence_start: fields.evidence_start,
    evidence_end: fields.evidence_end,
    frequency: fields.frequency || null,
    cultural_flag: fields.cultural_flag || null,
    cultural_note: fields.cultural_note.trim() || null,
    risk_level: fields.risk_level || null,
    risk_rationale: fields.risk_rationale.trim() || null,
  };
}

function detailFromError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((item) => item?.msg)
        .filter((message): message is string => typeof message === "string")
        .join(" ");
    }
  }
  return "Your changes could not be saved. They remain in this form; retry when the connection is available.";
}

function selectedOption(
  options: AnnotationOption[],
  value: string,
): AnnotationOption | undefined {
  return options.find((option) => option.value === value);
}

export type AnnotationFormHandle = {
  setEvidence(selection: EvidenceSelection): void;
};

type AnnotationFormProps = {
  record: WorkspaceRecord;
  initialAnnotation: AnnotationResponse | null;
  onEvidenceChange: (
    evidenceSpan: string,
    start: number | null,
    end: number | null,
  ) => void;
};

const AnnotationForm = forwardRef<AnnotationFormHandle, AnnotationFormProps>(
  function AnnotationForm(
    { record, initialAnnotation, onEvidenceChange },
    ref: ForwardedRef<AnnotationFormHandle>,
  ) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const [fields, setFields] = useState<DraftFields>(() =>
      fieldsFromAnnotation(initialAnnotation),
    );
    const [saveStatus, setSaveStatus] = useState<SaveStatus>(() =>
      initialAnnotation ? "saved" : "idle",
    );
    const [saveError, setSaveError] = useState("");
    const [validationErrors, setValidationErrors] = useState<string[]>([]);
    const [flagReason, setFlagReason] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isFlagging, setIsFlagging] = useState(false);
    const fieldsRef = useRef(fields);
    const savedSnapshotRef = useRef(
      JSON.stringify(payloadFromFields(record.id, fields)),
    );
    const savePromiseRef = useRef<Promise<boolean> | null>(null);
    const persistRef = useRef<(draft: DraftFields) => Promise<boolean>>(
      async () => false,
    );
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const frequencyOptions = record.annotation_config?.frequency_options ?? [];
    const culturalOptions =
      record.annotation_config?.cultural_flag_options ?? [];
    const riskOptions = record.annotation_config?.risk_options ?? [];
    const labels = record.codebook?.labels ?? [];
    const selectedCulturalOption = selectedOption(
      culturalOptions,
      fields.cultural_flag,
    );
    const selectedRiskOption = selectedOption(riskOptions, fields.risk_level);

  const persist = useCallback(
    async (draft: DraftFields): Promise<boolean> => {
      const payload = payloadFromFields(record.id, draft);
      const snapshot = JSON.stringify(payload);
      if (snapshot === savedSnapshotRef.current) {
        setSaveStatus("saved");
        setSaveError("");
        return true;
      }

      if (savePromiseRef.current) {
        const activeResult = await savePromiseRef.current;
        if (!activeResult) return false;
        if (
          JSON.stringify(payloadFromFields(record.id, fieldsRef.current)) !==
          savedSnapshotRef.current
        ) {
          return persistRef.current(fieldsRef.current);
        }
        return true;
      }

      setSaveStatus("saving");
      setSaveError("");
      let saved = false;
      const request = saveDraft(payload)
        .then(() => {
          saved = true;
          savedSnapshotRef.current = snapshot;
          setSaveStatus("saved");
          setSaveError("");
          return true;
        })
        .catch((error: unknown) => {
          setSaveStatus("error");
          setSaveError(detailFromError(error));
          return false;
        })
        .finally(() => {
          savePromiseRef.current = null;
          const currentSnapshot = JSON.stringify(
            payloadFromFields(record.id, fieldsRef.current),
          );
          if (saved && currentSnapshot !== savedSnapshotRef.current) {
            setSaveStatus("dirty");
            saveTimerRef.current = setTimeout(() => {
              void persistRef.current(fieldsRef.current);
            }, 250);
          }
        });
      savePromiseRef.current = request;
      return request;
    },
    [record.id],
  );
  useEffect(() => {
    persistRef.current = persist;
  }, [persist]);

  useEffect(() => {
    const currentSnapshot = JSON.stringify(
      payloadFromFields(record.id, fields),
    );
    if (currentSnapshot === savedSnapshotRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void persist(fieldsRef.current);
    }, 900);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [fields, persist, record.id]);

  useEffect(
    () => () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    },
    [],
  );

  const nextRecord = useMutation({
    mutationFn: getNextRecord,
    onSuccess: (next) => {
      if (next) {
        router.push(`/queue/${next.id}`);
      } else {
        toast.success("No more assigned records are waiting.");
        router.push("/queue");
      }
    },
    onError: () => {
      toast.error("The record was saved, but the next record could not be loaded.");
      router.push("/queue");
    },
  });

  function updateField<K extends keyof DraftFields>(
    key: K,
    value: DraftFields[K],
  ) {
    const nextFields = { ...fieldsRef.current, [key]: value };
    fieldsRef.current = nextFields;
    setFields(nextFields);
    setValidationErrors([]);
    setSaveStatus("dirty");
    setSaveError("");
    if (
      key === "evidence_span" ||
      key === "evidence_start" ||
      key === "evidence_end"
    ) {
      onEvidenceChange(
        nextFields.evidence_span,
        nextFields.evidence_start,
        nextFields.evidence_end,
      );
    }
  }

  useImperativeHandle(
    ref,
    () => ({
      setEvidence(selection: EvidenceSelection) {
        const nextFields = {
          ...fieldsRef.current,
          evidence_span: selection.text,
          evidence_start: selection.start,
          evidence_end: selection.end,
        };
        fieldsRef.current = nextFields;
        setFields(nextFields);
        setSaveStatus("dirty");
        setValidationErrors([]);
        onEvidenceChange(
          selection.text,
          selection.start,
          selection.end,
        );
      },
    }),
    [onEvidenceChange],
  );

  function validate(): string[] {
    const errors: string[] = [];
    if (!record.codebook || record.codebook.status !== "PUBLISHED") {
      errors.push("A published codebook must be assigned to this dataset version.");
    }
    if (!labels.some((label) => label.label_name === fields.construct)) {
      errors.push("Choose a construct from the published codebook.");
    }
    if (!fields.evidence_span.trim()) {
      errors.push("Select or enter the evidence span from the transcript.");
    } else if (!record.transcript.includes(fields.evidence_span.trim())) {
      errors.push("Evidence must exactly match text in the transcript.");
    }
    if (!selectedOption(frequencyOptions, fields.frequency)) {
      errors.push("Choose a configured frequency category.");
    }
    if (!selectedRiskOption) {
      errors.push("Choose a configured risk level.");
    } else if (
      selectedRiskOption.requires_note &&
      !fields.risk_rationale.trim()
    ) {
      errors.push("Add the rationale required by the selected risk level.");
    }
    if (
      fields.cultural_flag &&
      !selectedCulturalOption
    ) {
      errors.push("Choose a configured cultural expression option.");
    }
    if (
      selectedCulturalOption?.requires_note &&
      !fields.cultural_note.trim()
    ) {
      errors.push("Add the note required by the selected cultural option.");
    }
    return errors;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validate();
    setValidationErrors(errors);
    if (errors.length > 0) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setIsSubmitting(true);
    try {
      if (savePromiseRef.current && !(await savePromiseRef.current)) {
        return;
      }
      const currentFields = fieldsRef.current;
      await submitAnnotation({
        ...payloadFromFields(record.id, currentFields),
        construct: currentFields.construct.trim(),
        evidence_span: currentFields.evidence_span.trim(),
        frequency: currentFields.frequency,
        risk_level: currentFields.risk_level,
      });
      savedSnapshotRef.current = JSON.stringify(
        payloadFromFields(record.id, currentFields),
      );
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
      await queryClient.invalidateQueries({ queryKey: ["queue-stats"] });
      toast.success(
        selectedRiskOption?.requires_review ||
          selectedCulturalOption?.requires_review
          ? "Annotation submitted and routed to supervisor review."
          : "Annotation submitted.",
      );
      nextRecord.mutate();
    } catch (error) {
      setSaveError(detailFromError(error));
      setSaveStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function flag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!flagReason.trim()) {
      setValidationErrors(["Explain why this record needs supervisor review."]);
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const saved = await persist(fieldsRef.current);
    if (!saved) return;

    setIsFlagging(true);
    try {
      await flagRecord(record.id, flagReason.trim());
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
      await queryClient.invalidateQueries({ queryKey: ["queue-stats"] });
      toast.success("Record flagged for supervisor review.");
      nextRecord.mutate();
    } catch (error) {
      setSaveError(detailFromError(error));
      setSaveStatus("error");
    } finally {
      setIsFlagging(false);
    }
  }

  async function saveAndNext() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const saved = await persist(fieldsRef.current);
    if (!saved) return;
    try {
      await startAnnotation(record.id);
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
      await queryClient.invalidateQueries({ queryKey: ["queue-stats"] });
      nextRecord.mutate();
    } catch (error) {
      setSaveError(detailFromError(error));
      setSaveStatus("error");
    }
  }

  const isConfigurationReady =
    Boolean(record.codebook?.status === "PUBLISHED") &&
    labels.length > 0 &&
    frequencyOptions.length > 0 &&
    riskOptions.length > 0;
  const recordCanEdit = ["ASSIGNED", "IN_PROGRESS", "RETURNED"].includes(
    record.state,
  );
  const isBusy =
    isSubmitting || isFlagging || nextRecord.isPending || !recordCanEdit;

  return (
    <section className="surface-card space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Annotation</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Apply the versioned codebook. Your draft autosaves as you work.
          </p>
        </div>
        <p
          aria-live="polite"
          className={`text-xs font-medium ${
            saveStatus === "error"
              ? "text-red-700 dark:text-red-300"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          {saveStatus === "saving" && "Saving…"}
          {saveStatus === "saved" && "Saved"}
          {saveStatus === "dirty" && "Unsaved changes"}
          {saveStatus === "error" && "Save failed"}
          {saveStatus === "idle" && "Draft not started"}
        </p>
      </div>

      {!isConfigurationReady && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
        >
          An administrator must assign a published codebook and configure
          frequency and risk choices for this dataset version before submission.
          Your draft can still be saved.
        </div>
      )}
      {!recordCanEdit && (
        <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
          This record is {record.state.replaceAll("_", " ").toLowerCase()} and
          cannot be edited here.
        </p>
      )}

      {saveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
        >
          <p>{saveError}</p>
          <button
            type="button"
            disabled={saveStatus === "saving"}
            onClick={() => void persist(fieldsRef.current)}
            className="mt-2 font-semibold underline"
          >
            Retry save
          </button>
        </div>
      )}

      {validationErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
        >
          <p className="font-semibold">Complete these items before continuing:</p>
          <ul className="mt-1 list-disc pl-5">
            {validationErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={submit} className="space-y-5">
        <label className="block space-y-2 text-sm font-medium">
          <span>Clinical construct <span aria-hidden="true">*</span></span>
          <select
            required
            value={fields.construct}
            onChange={(event) => updateField("construct", event.target.value)}
            disabled={labels.length === 0 || isBusy}
            className="w-full px-3 py-2.5"
          >
            <option value="">Select a codebook label</option>
            {labels.map((label) => (
              <option key={label.id} value={label.label_name}>
                {label.label_name}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-2 text-sm font-medium">
          <span>Evidence span <span aria-hidden="true">*</span></span>
          <textarea
            required
            value={fields.evidence_span}
            onChange={(event) => {
              updateField("evidence_span", event.target.value);
              updateField("evidence_start", null);
              updateField("evidence_end", null);
            }}
            placeholder="Select text in the transcript, or enter an exact span."
            rows={4}
            disabled={isBusy}
            className="w-full px-3 py-2.5 text-sm leading-6"
          />
          <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
            The submitted span must match the source transcript exactly.
          </span>
        </label>

        <label className="block space-y-2 text-sm font-medium">
          <span>Frequency category <span aria-hidden="true">*</span></span>
          <select
            required
            value={fields.frequency}
            onChange={(event) => updateField("frequency", event.target.value)}
            disabled={frequencyOptions.length === 0 || isBusy}
            className="w-full px-3 py-2.5"
          >
            <option value="">Select a configured category</option>
            {frequencyOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {selectedOption(frequencyOptions, fields.frequency)?.guidance && (
            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
              {selectedOption(frequencyOptions, fields.frequency)?.guidance}
            </span>
          )}
        </label>

        {culturalOptions.length > 0 && (
          <>
            <label className="block space-y-2 text-sm font-medium">
              <span>Cultural expression</span>
              <select
                value={fields.cultural_flag}
                onChange={(event) =>
                  updateField("cultural_flag", event.target.value)
                }
                disabled={isBusy}
                className="w-full px-3 py-2.5"
              >
                <option value="">No cultural flag selected</option>
                {culturalOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {selectedCulturalOption?.guidance && (
                <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
                  {selectedCulturalOption.guidance}
                </span>
              )}
              {selectedCulturalOption?.requires_review && (
                <span className="block text-xs font-semibold text-amber-800 dark:text-amber-200">
                  Selecting this choice routes the submitted record to supervisor review.
                </span>
              )}
            </label>
            {selectedCulturalOption?.requires_note && (
              <label className="block space-y-2 text-sm font-medium">
                <span>Explanation <span aria-hidden="true">*</span></span>
                <textarea
                  required
                  rows={3}
                  value={fields.cultural_note}
                  onChange={(event) =>
                    updateField("cultural_note", event.target.value)
                  }
                  disabled={isBusy}
                  className="w-full px-3 py-2.5"
                />
              </label>
            )}
          </>
        )}

        <label className="block space-y-2 text-sm font-medium">
          <span>Risk level <span aria-hidden="true">*</span></span>
          <select
            required
            value={fields.risk_level}
            onChange={(event) => updateField("risk_level", event.target.value)}
            disabled={riskOptions.length === 0 || isBusy}
            className="w-full px-3 py-2.5"
          >
            <option value="">Select a configured risk level</option>
            {riskOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {selectedRiskOption?.guidance && (
            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
              {selectedRiskOption.guidance}
            </span>
          )}
          {selectedRiskOption?.requires_review && (
            <span className="block text-xs font-semibold text-amber-800 dark:text-amber-200">
              This choice routes the submitted record to supervisor review.
            </span>
          )}
        </label>
        {selectedRiskOption?.requires_note && (
          <label className="block space-y-2 text-sm font-medium">
            <span>Risk rationale <span aria-hidden="true">*</span></span>
            <textarea
              required
              rows={3}
              value={fields.risk_rationale}
              onChange={(event) =>
                updateField("risk_rationale", event.target.value)
              }
              disabled={isBusy}
              className="w-full px-3 py-2.5"
            />
          </label>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => void persist(fieldsRef.current)}
            disabled={isBusy || saveStatus === "saving" || saveStatus === "saved"}
            className="button-secondary"
          >
            {saveStatus === "saving" ? "Saving…" : "Save draft now"}
          </button>
          <button
            type="button"
            onClick={() => void saveAndNext()}
            disabled={isBusy}
            className="button-secondary"
          >
            Save and next record
          </button>
          <button
            type="submit"
            disabled={isBusy || !isConfigurationReady}
            className="button-primary"
          >
            {isSubmitting ? "Submitting…" : "Submit annotation"}
          </button>
        </div>
      </form>

      <details className="border-t border-border pt-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Flag for supervisor review
        </summary>
        <form onSubmit={flag} className="mt-3 space-y-3">
          <label className="block space-y-2 text-sm font-medium">
            <span>Reason for review <span aria-hidden="true">*</span></span>
            <textarea
              required
              minLength={1}
              maxLength={1000}
              rows={3}
              value={flagReason}
              onChange={(event) => setFlagReason(event.target.value)}
              placeholder="Explain what needs supervisor attention."
              disabled={isBusy}
              className="w-full px-3 py-2.5"
            />
          </label>
          <button
            type="submit"
            disabled={isBusy}
            className="button-secondary border-amber-400 text-amber-900 dark:text-amber-100"
          >
            {isFlagging ? "Flagging…" : "Flag record"}
          </button>
        </form>
      </details>
    </section>
  );
  },
);

AnnotationForm.displayName = "AnnotationForm";

export default AnnotationForm;
