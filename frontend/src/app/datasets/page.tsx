"use client";

import DatasetCard from "@/components/datasets/DatasetCard";
import CreateDatasetDialog from "@/components/datasets/CreateDatasetDialog";
import DatasetLoadError from "@/components/datasets/DatasetLoadError";

import { useDatasets } from "@/hooks/useDatasets";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/providers/AuthProvider";

export default function DatasetsPage() {
  const { data, isLoading, isError, error, refetch } =
    useDatasets();
  const { profile, activeProject } = useAuth();
  const canCreateDataset =
    profile?.role === "ADMIN" ||
    profile?.role === "SUPERVISOR" ||
    profile?.role === "RESEARCH_LEAD";

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (isError || !data) {
    return (
      <DatasetLoadError
        error={error}
        resource="list"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="page-header flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Datasets</h1>
          <p className="page-description">
            Organize source files and keep each study’s annotation work in one place.
          </p>
        </div>
        {canCreateDataset && <CreateDatasetDialog />}
      </header>

      {data.length === 0 ? (
        <section className="surface-card space-y-2 p-6 text-center sm:p-9">
          <h2 className="text-lg font-semibold">No datasets in this project yet</h2>
          <p className="mx-auto max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300">
            {canCreateDataset
              ? "Create a dataset to begin organizing records and annotation work."
              : `No datasets are available in ${activeProject?.name ?? "this project"}. Ask a project supervisor or administrator to create a dataset or confirm that you have access.`}
          </p>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {data.map((dataset) => (
            <DatasetCard
              key={dataset.id}
              dataset={dataset}
            />
          ))}
        </div>
      )}
    </div>
  );
}