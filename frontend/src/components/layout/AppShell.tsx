"use client";

import { ArrowLeft, Leaf, Menu, Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import NetworkStatus from "@/components/layout/NetworkStatus";
import Sidebar from "@/components/layout/Sidebar";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { useAuth } from "@/providers/AuthProvider";

export default function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectError, setProjectError] = useState<string | null>(null);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const { profile, projects, activeProject, selectProject, createProject } =
    useAuth();
  const isDashboard = pathname === "/dashboard";

  if (pathname === "/login") {
    return children;
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  async function handleCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProjectError(null);
    setIsCreatingProject(true);
    try {
      await createProject(projectName.trim());
      setProjectName("");
      setProjectFormOpen(false);
      toast.success("Project created.");
      router.push("/dashboard");
      router.refresh();
    } catch (error) {
      setProjectError(
        error instanceof Error ? error.message : "Could not create project.",
      );
    } finally {
      setIsCreatingProject(false);
    }
  }

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-background text-foreground">
        {mobileMenuOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={closeMobileMenu}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          />
        )}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              aria-controls="main-sidebar"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-border text-slate-600 transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 lg:hidden"
            >
              <Menu size={19} aria-hidden="true" />
            </button>
            <Link
              href="/dashboard"
              className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-accent-50 text-accent-500">
                <Leaf size={18} aria-hidden="true" />
              </span>
              <span className="text-slate-950 dark:text-white">
                <span className="text-accent-500">Gen</span>Annotate
              </span>
            </Link>
          </div>

          {activeProject && (
            <label className="hidden min-w-0 items-center gap-3 border-l border-border pl-5 md:flex">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                Project
              </span>
              <select
                aria-label="Active project"
                value={activeProject.id}
                onChange={(event) => selectProject(event.target.value)}
                disabled={projects.length < 2}
                className="min-h-10 max-w-64 border-0 bg-transparent px-2 text-sm font-semibold disabled:opacity-80"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <a
              href="https://app.gencurate.com"
              aria-label="Back to Gencurate"
              title="Back to Gencurate"
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 transition hover:bg-surface-muted hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:text-slate-300 dark:hover:text-brand-100 sm:px-3"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="hidden md:inline">Back to Gencurate</span>
            </a>
            {profile?.role === "ADMIN" && (
              <div className="relative">
                <button
                  type="button"
                  aria-label={projectFormOpen ? "Close project form" : "Create project"}
                  aria-expanded={projectFormOpen}
                  aria-controls="new-project-form"
                  onClick={() => {
                    setProjectFormOpen((open) => !open);
                    setProjectError(null);
                  }}
                  className="button-primary min-h-10 gap-2 px-3 text-xs sm:px-4 sm:text-sm"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span className="hidden sm:inline">New project</span>
                </button>
                {projectFormOpen && (
                  <div
                    id="new-project-form"
                    className="absolute right-0 top-full z-[60] mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-surface p-4 shadow-xl"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h2 className="font-semibold">Create a project</h2>
                      <button
                        type="button"
                        aria-label="Close project form"
                        onClick={() => setProjectFormOpen(false)}
                        className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-surface-muted"
                      >
                        <X size={17} aria-hidden="true" />
                      </button>
                    </div>
                    <form onSubmit={handleCreateProject} className="space-y-3">
                      <label className="block text-sm font-medium">
                        Project name
                        <input
                          autoFocus
                          value={projectName}
                          onChange={(event) =>
                            setProjectName(event.target.value)
                          }
                          minLength={2}
                          maxLength={255}
                          required
                          disabled={isCreatingProject}
                          placeholder="e.g. Community health study"
                          className="mt-1.5 min-h-11 w-full px-3 font-normal"
                        />
                      </label>
                      {projectError && (
                        <p
                          role="alert"
                          className="text-sm text-red-700 dark:text-red-300"
                        >
                          {projectError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={isCreatingProject}
                        className="button-primary w-full disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isCreatingProject ? "Creating..." : "Create project"}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
            <ThemeToggle compact placement="bottom" />
            <div className="flex min-w-0 items-center gap-2 border-l border-border pl-2 sm:gap-3 sm:pl-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-50 text-sm font-semibold text-accent-500">
                {profile?.full_name?.trim().charAt(0).toUpperCase() ?? "U"}
              </span>
              <div className="hidden min-w-0 sm:block">
                <p className="max-w-40 truncate text-sm font-semibold">
                  {profile?.full_name ?? "Your account"}
                </p>
                <p className="truncate text-xs capitalize text-slate-500 dark:text-slate-400">
                  {profile?.role.replaceAll("_", " ").toLowerCase()}
                </p>
              </div>
            </div>
          </div>
        </header>

        <div className="flex min-h-[calc(100vh-4rem)]">
          <Sidebar
            mobileMenuOpen={mobileMenuOpen}
            onClose={closeMobileMenu}
          />
          <div className="flex min-h-[calc(100vh-4rem)] min-w-0 flex-1 flex-col">
            <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
              <div className="mb-4 flex justify-end">
                <NetworkStatus />
              </div>
              {!isDashboard && (
                <Link
                  href="/dashboard"
                  className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-600 transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600 dark:text-slate-300 dark:hover:text-brand-100"
                >
                  <ArrowLeft size={17} aria-hidden="true" />
                  Back to main dashboard
                </Link>
              )}
              {children}
            </main>
            <footer className="hidden border-t border-border px-8 py-4 text-xs text-slate-400 sm:block">
              GenAnnotate <span aria-hidden="true">·</span> Collaborative annotation workspace
            </footer>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
