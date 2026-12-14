import Link from "next/link";
import type { Dataset } from "@/services/datasets";

type Props = {
  dataset: Dataset;
  selected?: boolean;
  onSelect?: (datasetId: string, selected: boolean) => void;
};

export default function DatasetCard({
  dataset,
  selected = false,
  onSelect,
}: Props) {
  return (
    <article
      className={`surface-card p-5 transition-colors ${
        selected ? "border-brand-600 ring-2 ring-brand-600/20" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <Link
          href={`/datasets/${dataset.id}`}
          className="group min-w-0 flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          <h3 className="truncate text-base font-semibold tracking-tight group-hover:text-brand-700 dark:group-hover:text-brand-100">
            {dataset.name}
          </h3>

          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {dataset.latest_version
              ? `Latest: ${dataset.latest_version.label}`
              : "No imported versions"}
          </p>
        </Link>

        <div className="flex shrink-0 flex-col items-end gap-3">
          <span className="rounded-full bg-accent-50 px-2.5 py-1 text-xs font-semibold text-accent-500">
            {dataset.status.replaceAll("_", " ")}
          </span>
          {onSelect && (
            <input
              type="checkbox"
              checked={selected}
              onChange={(event) => onSelect(dataset.id, event.target.checked)}
              aria-label={`Select ${dataset.name} for deletion`}
              className="h-5 w-5 accent-brand-600"
            />
          )}
        </div>
      </div>
    </article>
  );
}