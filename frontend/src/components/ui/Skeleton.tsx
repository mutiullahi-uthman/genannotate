import { Leaf } from "lucide-react";

type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer rounded ${className}`}
    />
  );
}

export function WorkspaceLoading({
  message = "Preparing your workspace",
}: {
  message?: string;
}) {
  return (
    <div
      role="status"
      aria-label={message}
      aria-busy="true"
      className="flex min-h-[60vh] items-center justify-center p-6"
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-surface p-8 text-center shadow-xl">
        <div
          aria-hidden="true"
          className="absolute -right-12 -top-14 size-40 rounded-full bg-brand-100/70 blur-2xl"
        />
        <div className="relative mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-brand-100 text-brand-700">
          <Leaf size={25} aria-hidden="true" className="animate-pulse" />
        </div>
        <p className="relative text-sm font-semibold text-foreground">
          {message}
        </p>
        <p className="relative mt-2 text-xs text-slate-500 dark:text-slate-400">
          Getting everything ready for you
        </p>
        <div
          aria-hidden="true"
          className="relative mx-auto mt-6 flex w-24 items-center justify-center gap-1.5"
        >
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-1.5 animate-pulse rounded-full bg-brand-600"
              style={{ animationDelay: `${dot * 180}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      aria-busy="true"
      className="space-y-7"
    >
      <div className="space-y-3">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <Skeleton key={card} className="h-28" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
