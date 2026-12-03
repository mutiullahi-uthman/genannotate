"use client";

import { useState, type FormEvent } from "react";
import axios from "axios";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useCodebooks } from "@/hooks/useCodebooks";
import {
  updateDatasetVersionAnnotationConfig,
  type AnnotationOption,
  type DatasetVersion,
} from "@/services/datasets";

type OptionField =
  | "frequency_options"
  | "cultural_flag_options"
  | "risk_options";

const optionGroups: { key: OptionField; label: string }[] = [
  { key: "frequency_options", label: "Frequency" },
  { key: "cultural_flag_options", label: "Cultural expression" },
  { key: "risk_options", label: "Risk level" },
];

export default function DatasetAnnotationConfig({
  datasetId,
  version,
}: {
  datasetId: string;
  version: DatasetVersion;
}) {
  const {
    data: codebooks = [],
    isLoading: codebooksLoading,
    isError: codebooksError,
  } = useCodebooks();
  const queryClient = useQueryClient();
  const [codebookId, setCodebookId] = useState(version.codebook_id ?? "");
  const [options, setOptions] = useState<Record<OptionField, AnnotationOption[]>>(
    () => ({
      frequency_options: version.annotation_config?.frequency_options ?? [],
      cultural_flag_options:
        version.annotation_config?.cultural_flag_options ?? [],
      risk_options: version.annotation_config?.risk_options ?? [],
    }),
  );
  const mutation = useMutation({
    mutationFn: updateDatasetVersionAnnotationConfig,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["dataset", datasetId],
      });
      toast.success(`Annotation setup saved for ${version.label}.`);
    },
    onError: (error) => {
      const detail = axios.isAxiosError(error)
        ? error.response?.data?.detail
        : null;
      toast.error(
        typeof detail === "string"
          ? detail
          : "Annotation setup could not be saved.",
      );
    },
  });

  function updateOption(
    field: OptionField,
    index: number,
    update: Partial<AnnotationOption>,
  ) {
    setOptions((current) => ({
      ...current,
      [field]: current[field].map((option, optionIndex) =>
        optionIndex === index ? { ...option, ...update } : option,
      ),
    }));
  }

  function addOption(field: OptionField) {
    setOptions((current) => ({
      ...current,
      [field]: [
        ...current[field],
        {
          value: "",
          label: "",
          guidance: "",
          requires_note: false,
          requires_review: false,
        },
      ],
    }));
  }

  function removeOption(field: OptionField, index: number) {
    setOptions((current) => ({
      ...current,
      [field]: current[field].filter((_, optionIndex) => optionIndex !== index),
    }));
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({
      datasetId,
      versionId: version.id,
      codebook_id: codebookId || null,
      ...options,
    });
  }

  return (
    <form onSubmit={save} className="surface-card space-y-5 p-5">
      <div>
        <h3 className="font-semibold">Annotation setup · {version.label}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure approved choices for this dataset version. Annotation is
          blocked until required choices and a published codebook are set.
          These settings lock when annotation work starts.
        </p>
      </div>

      {codebooksError && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          Published codebooks could not be loaded. Retry before saving annotation setup.
        </p>
      )}

      <label className="block space-y-2 text-sm font-medium">
        <span>Published codebook</span>
        <select
          required
          value={codebookId}
          disabled={codebooksLoading || codebooksError}
          onChange={(event) => setCodebookId(event.target.value)}
          className="w-full px-3 py-2.5"
        >
          <option value="">Select a codebook</option>
          {codebooks
            .filter((codebook) => codebook.status === "PUBLISHED")
            .map((codebook) => (
              <option key={codebook.id} value={codebook.id}>
                {codebook.name} · v{codebook.version}
              </option>
            ))}
        </select>
      </label>

      <div className="grid gap-5 xl:grid-cols-3">
        {optionGroups.map(({ key, label }) => (
          <fieldset key={key} className="space-y-3 rounded-xl border border-border p-4">
            <legend className="px-1 text-sm font-semibold">{label} options</legend>
            {options[key].map((option, index) => (
              <div
                key={`${key}-${index}`}
                className="space-y-2 rounded-lg bg-surface-muted p-3"
              >
                <label className="block space-y-1 text-xs">
                  <span>Stored value</span>
                  <input
                    required
                    maxLength={100}
                    pattern="[A-Za-z0-9][A-Za-z0-9_-]*"
                    title="Use letters, numbers, underscores, or hyphens; start with a letter or number."
                    value={option.value}
                    onChange={(event) =>
                      updateOption(key, index, { value: event.target.value })
                    }
                    className="w-full px-2.5 py-2"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span>Display label</span>
                  <input
                    required
                    maxLength={255}
                    value={option.label}
                    onChange={(event) =>
                      updateOption(key, index, { label: event.target.value })
                    }
                    className="w-full px-2.5 py-2"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span>Guidance for annotators</span>
                  <textarea
                    rows={2}
                    value={option.guidance ?? ""}
                    onChange={(event) =>
                      updateOption(key, index, { guidance: event.target.value })
                    }
                    className="w-full px-2.5 py-2"
                  />
                </label>
                {key !== "frequency_options" && (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={option.requires_note}
                        onChange={(event) =>
                          updateOption(key, index, {
                            requires_note: event.target.checked,
                          })
                        }
                      />
                      Require an explanation when selected
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={option.requires_review}
                        onChange={(event) =>
                          updateOption(key, index, {
                            requires_review: event.target.checked,
                          })
                        }
                      />
                      Route the record to supervisor review
                    </label>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeOption(key, index)}
                  className="text-xs font-medium text-red-700 dark:text-red-300"
                >
                  Remove option
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addOption(key)}
              className="button-secondary min-h-9 px-3 py-1.5 text-xs"
            >
              Add {label.toLowerCase()} option
            </button>
          </fieldset>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={mutation.isPending || codebooksLoading || codebooksError}
          className="button-primary"
        >
          {mutation.isPending ? "Saving setup…" : "Save annotation setup"}
        </button>
      </div>
    </form>
  );
}
