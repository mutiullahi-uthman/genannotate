"use client";

import { signOut } from "firebase/auth";
import { ArrowLeft, Clock3, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { WorkspaceLoading } from "@/components/ui/Skeleton";
import { redirect, useRouter } from "next/navigation";
import { toast } from "sonner";
import { getFirebaseAuth } from "@/lib/firebase";

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile, loading, error, refreshProfile } =
    useAuth();
  const router = useRouter();

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <WorkspaceLoading />
      </div>
    );
  }

  if (!user) {
    redirect("/login");
  }

  if (!profile) {
    const firstName =
      user?.displayName?.trim().split(/\s+/)[0] || "there";

    async function handleSignOut() {
      try {
        await signOut(getFirebaseAuth());
        router.replace("/login");
      } catch {
        toast.error("Could not sign out. Please try again.");
      }
    }

    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-5 sm:p-8">
        <section
          aria-live={error ? "off" : "polite"}
          className="surface-card w-full max-w-xl p-6 sm:p-9"
        >
          <a
            href="https://app.gencurate.com"
            className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-600 transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600 dark:text-slate-300 dark:hover:text-brand-100"
          >
            <ArrowLeft size={17} aria-hidden="true" />
            Back to Gencurate
          </a>
          <div className="mb-6 grid size-14 place-items-center rounded-2xl bg-accent-50 text-accent-500">
            {error ? (
              <ShieldCheck size={26} aria-hidden="true" />
            ) : (
              <Clock3 size={26} aria-hidden="true" />
            )}
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent-500">
            Workspace access
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
            {error
              ? "We couldn’t verify your access"
              : `Welcome, ${firstName}`}
          </h1>

          {error ? (
            <p role="alert" className="mt-3 text-sm leading-6 text-red-700 dark:text-red-300">
              {error}
            </p>
          ) : (
            <>
              <h2 className="mt-3 text-lg font-semibold">
                Your account is waiting for project access
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                A project administrator must add you to a project and assign
                your role before you can use the workspace.
              </p>
              <div className="mt-5 rounded-xl border border-accent-500/25 bg-accent-50 p-4 dark:border-accent-500/40 dark:bg-accent-500/10">
                <p className="text-sm font-semibold">What happens next?</p>
                <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  <li>Your administrator adds you to the right project.</li>
                  <li>They assign a role that matches your responsibilities.</li>
                  <li>Use “Check access” here once they confirm it.</li>
                </ol>
              </div>
            </>
          )}

          {user.email && (
            <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">
              Signed in as <span className="font-medium text-foreground">{user.email}</span>
            </p>
          )}

          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={refreshProfile}
              className="button-primary"
            >
              Check access
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="button-secondary inline-flex items-center gap-2"
            >
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </section>
      </main>
    );
  }

  return children;
}