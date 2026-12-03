"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle,
  CircleAlert,
  ClipboardCheck,
  Database,
  Download,
  FileBarChart,
  ListChecks,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import AnnotatorDashboard from "@/components/dashboard/AnnotatorDashboard";
import { useReports, useLanguageStats } from "@/hooks/useReports";
import { useAuth } from "@/providers/AuthProvider";
import { PageSkeleton } from "@/components/ui/Skeleton";

export default function DashboardContent() {
  const { profile } = useAuth();
  const canViewReports =
    profile?.role === "ADMIN" ||
    profile?.role === "SUPERVISOR" ||
    profile?.role === "RESEARCH_LEAD";

  if (!canViewReports) {
    return <AnnotatorDashboard />;
  }

  return <ReportDashboard />;
}

function ReportDashboard() {
  const { activeProject, profile } = useAuth();
  const summary = useReports();
  const languages = useLanguageStats();

  if (summary.isLoading || languages.isLoading) {
    return <PageSkeleton />;
  }

  if (summary.isError || languages.isError || !summary.data || !languages.data) {
    return (
      <p role="alert" className="surface-card p-5 text-red-700 dark:text-red-300">
        Dashboard metrics could not be loaded. Please try again later.
      </p>
    );
  }

  const stats = summary.data;
  const workflow = stats.record_workflow.map((item) => ({
    ...item,
    state: item.state.replaceAll("_", " "),
  }));
  const languageData = languages.data.map((item) => ({
    ...item,
    language: item.language.replaceAll("_", " "),
  }));
  const firstName = profile?.full_name?.split(/\s+/)[0] || "Researcher";
  const primaryAction =
    profile?.role === "ADMIN"
      ? { href: "/datasets", label: "Manage datasets" }
      : profile?.role === "SUPERVISOR"
        ? { href: "/assignments", label: "Review assignments" }
        : { href: "/datasets", label: "Explore datasets" };

  return (
    <div className="space-y-7">
      <header className="dashboard-hero p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="absolute -right-16 -top-28 size-80 rounded-full bg-accent-500/20 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-80">
              Project overview
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 opacity-85 sm:text-base">
              Track annotation activity and quality for{" "}
              <span className="font-semibold">
                {activeProject?.name ?? "your workspace"}
              </span>
              .
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={primaryAction.href}
              className="button-primary button-primary-accent"
            >
              {primaryAction.label}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              href="/reports"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-current/20 px-4 text-sm font-semibold transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
            >
              Reports
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <section
        aria-label="Project metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"
      >
        <MetricCard
          title="Total records"
          value={stats.total_records}
          icon={Database}
        />
        <MetricCard
          title="Assigned"
          value={stats.assigned_records}
          icon={ListChecks}
          tone="green"
        />
        <MetricCard
          title="In progress"
          value={stats.in_progress_records}
          icon={ClipboardCheck}
        />
        <MetricCard
          title="Submitted"
          value={stats.submitted_records}
          icon={FileBarChart}
          tone="green"
        />
        <MetricCard
          title="Approved"
          value={stats.approved_records}
          icon={CheckCircle}
        />
        <MetricCard
          title="Flagged"
          value={stats.flagged_records}
          icon={CircleAlert}
          tone="green"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="surface-card min-w-0 p-4 sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold">Record workflow</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Current status across records in this project
            </p>
          </div>
          {stats.total_records === 0 ? (
            <ChartEmptyState message="Records will appear here after a dataset is imported." />
          ) : (
            <div className="h-80 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={workflow}
                  layout="vertical"
                  margin={{ top: 4, right: 12, bottom: 4, left: 8 }}
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "var(--foreground)" }}
                  />
                  <YAxis
                    type="category"
                    dataKey="state"
                    width={125}
                    tick={{ fontSize: 12, fill: "var(--foreground)" }}
                    tickFormatter={(state: string) =>
                      state.replace(/\b\w/g, (letter) => letter.toUpperCase())
                    }
                  />
                  <Tooltip
                    formatter={(value) => [value, "Records"]}
                    labelFormatter={(state) =>
                      String(state).replace(/\b\w/g, (letter) => letter.toUpperCase())
                    }
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--foreground)",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Records"
                    fill="var(--brand)"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="surface-card min-w-0 p-4 sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold">Records by language</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Distribution across your dataset
            </p>
          </div>
          {languageData.length === 0 ? (
            <ChartEmptyState message="No language data is available for this project yet." />
          ) : (
            <div className="h-64 min-w-0 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={languageData}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="language"
                    tick={{ fontSize: 12, fill: "var(--foreground)" }}
                    tickFormatter={(language: string) =>
                      language.replace(/\b\w/g, (letter) => letter.toUpperCase())
                    }
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "var(--foreground)" }}
                  />
                  <Tooltip
                    formatter={(value) => [value, "Records"]}
                    labelFormatter={(language) =>
                      String(language).replace(/\b\w/g, (letter) => letter.toUpperCase())
                    }
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--foreground)",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Records"
                    fill="var(--brand)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {profile?.role === "ADMIN" && <ProjectWorkflow />}
    </div>
  );
}

function ProjectWorkflow() {
  const steps = [
    {
      label: "Manage project access",
      description: "Add collaborators and set their roles for this project.",
      href: "/users",
      action: "Manage users",
      icon: Users,
    },
    {
      label: "Prepare the codebook",
      description: "Define labels and publish the version annotators will use.",
      href: "/codebooks",
      action: "Manage codebooks",
      icon: BookOpen,
    },
    {
      label: "Publish annotation guidelines",
      description: "Give annotators clear project-specific instructions and examples.",
      href: "/guidelines",
      action: "Manage guidelines",
      icon: BookOpen,
    },
    {
      label: "Create and validate a dataset",
      description: "Upload source data and review validation before assigning.",
      href: "/datasets",
      action: "Manage datasets",
      icon: Database,
    },
    {
      label: "Assign records",
      description: "Distribute validated records to project annotators.",
      href: "/assignments",
      action: "Assign records",
      icon: ListChecks,
    },
    {
      label: "Annotate records",
      description: "Complete assigned work using the active codebook.",
      href: "/queue",
      action: "Open annotation queue",
      icon: ClipboardCheck,
    },
    {
      label: "Review submissions",
      description: "Approve submissions or return them for correction.",
      href: "/review",
      action: "Review submissions",
      icon: ClipboardCheck,
    },
    {
      label: "Review project progress",
      description: "Monitor annotation and review activity for this project.",
      href: "/reports",
      action: "View reports",
      icon: FileBarChart,
    },
    {
      label: "Export approved work",
      description: "Create and track exports of approved records.",
      href: "/exports",
      action: "Manage exports",
      icon: Download,
    },
  ];

  return (
    <section aria-labelledby="project-workflow-title" className="space-y-4">
      <div>
        <h2 id="project-workflow-title" className="text-lg font-semibold">
          Project workflow
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Move from project setup to a reviewed, approved export. Dataset
          validation must succeed before records can be assigned.
        </p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step) => (
          <li key={step.href}>
            <Link
              href={step.href}
              className="surface-card group flex h-full min-h-44 flex-col p-4 transition-colors hover:border-brand-600/50 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand-600 sm:p-5"
            >
              <span className="mb-4 grid size-10 shrink-0 place-items-center rounded-full bg-accent-50 text-accent-500">
                <step.icon size={19} strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span className="break-words text-sm font-semibold leading-5 group-hover:text-brand-700 dark:group-hover:text-brand-100">
                {step.label}
              </span>
              <span className="mt-2 flex-1 break-words text-sm leading-5 text-slate-600 dark:text-slate-300">
                {step.description}
              </span>
              <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 group-hover:gap-3 dark:text-brand-100">
                {step.action}
                <span aria-hidden="true">→</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-64 items-center justify-center rounded-xl bg-surface-muted px-5 text-center text-sm text-slate-500 dark:text-slate-400 sm:h-72">
      {message}
    </div>
  );
}

function MetricCard({
  title,
  value,
  icon: Icon,
  tone = "blue",
}: {
  title: string;
  value: number;
  icon: LucideIcon;
  tone?: "blue" | "green";
}) {
  return (
    <article className="surface-card min-w-0 p-4 transition-shadow hover:shadow-md sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-medium leading-5 text-slate-600 dark:text-slate-300">
            {title}
          </p>
          <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-foreground sm:text-3xl">
            {value.toLocaleString()}
          </p>
        </div>
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-xl ${
            tone === "green"
              ? "bg-accent-50 text-accent-500"
              : "bg-brand-50 text-brand-700"
          }`}
        >
          <Icon size={20} aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}