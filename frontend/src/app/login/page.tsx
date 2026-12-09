"use client";

import {
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { ArrowLeft, ArrowRight, Leaf, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { getFirebaseAuth } from "@/lib/firebase";
import { useAuth } from "@/providers/AuthProvider";

const LAST_USER_FIRST_NAME_KEY = "genannotate-last-user-first-name";
const LAST_USER_FIRST_NAME_EVENT = "genannotate-last-user-first-name-change";

function getSavedFirstName() {
  const name = window.localStorage.getItem(LAST_USER_FIRST_NAME_KEY);
  return name?.trim() || null;
}

function subscribeToSavedFirstName(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(LAST_USER_FIRST_NAME_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LAST_USER_FIRST_NAME_EVENT, onChange);
  };
}

function saveFirstName(name: string) {
  window.localStorage.setItem(LAST_USER_FIRST_NAME_KEY, name);
  window.dispatchEvent(new Event(LAST_USER_FIRST_NAME_EVENT));
}

export default function LoginPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const savedFirstName = useSyncExternalStore(
    subscribeToSavedFirstName,
    getSavedFirstName,
    () => null,
  );
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    const fullName = profile?.full_name || user?.displayName;
    const firstName = fullName?.trim().split(/\s+/)[0];
    if (!firstName || firstName === savedFirstName) return;

    saveFirstName(firstName);
  }, [profile?.full_name, savedFirstName, user?.displayName]);

  const fullName = profile?.full_name || user?.displayName || savedFirstName;
  const firstName = fullName?.trim().split(/\s+/)[0] || null;

  async function signIn() {
    setIsSigningIn(true);
    try {
      const provider = new GoogleAuthProvider();
      const credential = await signInWithPopup(getFirebaseAuth(), provider);
      const name = credential.user.displayName?.trim().split(/\s+/)[0];
      if (name) {
        saveFirstName(name);
      }
      router.push("/dashboard");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Sign-in failed. Please try again.",
      );
    } finally {
      setIsSigningIn(false);
    }
  }

  return (
    <main className="min-h-dvh bg-white text-slate-950">
      <div className="grid min-h-dvh xl:grid-cols-2">
        <section className="flex min-h-dvh flex-col px-5 pb-6 pt-5 sm:px-10 sm:pb-7 sm:pt-7 lg:px-12 xl:px-16 2xl:px-20">
          <header className="flex items-center justify-between gap-4">
            <div className="inline-flex w-fit items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-accent-50 text-accent-500 shadow-sm">
                <Leaf size={19} aria-hidden="true" />
              </span>
              <span className="text-lg font-semibold tracking-tight text-slate-950">
                <span className="text-accent-500">Gen</span>Annotate
              </span>
            </div>
            <a
              href="https://app.gencurate.com"
              aria-label="Back to Gencurate"
              className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:px-3"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Gencurate</span>
            </a>
          </header>

          <div className="mx-auto flex w-full max-w-[430px] flex-1 flex-col justify-center py-8 sm:py-12 lg:py-8">
            <div className="mb-6 grid size-12 place-items-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100 sm:mb-8 sm:size-14">
              <ShieldCheck size={23} aria-hidden="true" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">
              Workspace access
            </p>
            <h1
              id="signin-heading"
              className="mt-3 text-[clamp(1.9rem,4vw,3rem)] font-semibold leading-[1.08] tracking-[-0.045em] text-slate-950"
            >
              {firstName ? `Welcome back, ${firstName}` : "Welcome to GenAnnotate"}
            </h1>
            <p className="mt-4 max-w-sm text-base leading-7 text-slate-600">
              {firstName
                ? "Sign in to your GenAnnotate workspace and pick up where your team left off."
                : "Sign in with Google to get started with your research workspace."}
            </p>

            <button
              type="button"
              onClick={signIn}
              disabled={isSigningIn}
              className="mt-7 inline-flex min-h-14 w-full items-center justify-between gap-4 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(29,78,216,0.18)] transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-wait disabled:opacity-70 sm:mt-9"
            >
              <span className="inline-flex items-center gap-3">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-6 shrink-0 rounded-full bg-white p-1"
                >
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.78-.07-1.54-.2-2.27H12v4.51h6.44c-.28 1.45-1.12 2.68-2.4 3.51v2.92h3.89c2.28-2.1 3.56-5.19 3.56-8.67z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.93l-3.89-2.92c-1.08.72-2.46 1.15-4.04 1.15-3.11 0-5.74-2.1-6.68-4.93H1.3v3.01C3.28 21.31 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.32 14.27c-.24-.72-.38-1.48-.38-2.27s.14-1.55.38-2.27V6.72H1.3C.47 8.37 0 10.12 0 12s.47 3.63 1.3 5.28l4.02-3.01z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.77c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.28 2.69 1.3 6.72l4.02 3.01C6.26 6.9 8.89 4.77 12 4.77z"
                  />
                </svg>
                <span>{isSigningIn ? "Signing in..." : "Continue with Google"}</span>
              </span>
              {!isSigningIn && <ArrowRight size={18} aria-hidden="true" />}
            </button>

            {!firstName && (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm font-semibold text-emerald-950">
                  First time here?
                </p>
                <p className="mt-1 text-sm leading-6 text-emerald-900">
                  After you sign in, a project administrator will add you to a
                  project and assign your role. If you already have access,
                  continue with the Google account your administrator added.
                </p>
              </div>
            )}

            <div className="mt-7 flex items-center gap-4 text-xs text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              <span>Secure sign-in</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <p className="mt-6 flex items-start gap-2.5 text-sm leading-6 text-slate-500">
              <ShieldCheck
                size={17}
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-blue-700"
              />
              {firstName
                ? " Continue with your Google account to access your team's research workspace."
                : " After you sign in, your project administrator will assign a role if you haven't already been granted access."}
            </p>
          </div>

          <footer className="text-center text-xs text-slate-400 sm:text-left">
            GenAnnotate <span aria-hidden="true">·</span> Collaborative
            annotation workspace
          </footer>
        </section>

        <aside
          aria-labelledby="brand-message"
          className="relative hidden min-h-dvh overflow-hidden bg-blue-700 px-6 py-6 text-white xl:flex xl:items-center xl:justify-center 2xl:px-16"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 760 900"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 size-full"
          >
            <defs>
              <linearGradient id="signin-blue" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#0b4fb5" />
                <stop offset="0.55" stopColor="#075fc9" />
                <stop offset="1" stopColor="#0875d8" />
              </linearGradient>
              <pattern
                id="signin-grid"
                width="38"
                height="38"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 38 0 L 0 0 0 38"
                  fill="none"
                  stroke="white"
                  strokeOpacity="0.08"
                  strokeWidth="1"
                />
              </pattern>
              <radialGradient id="signin-glow">
                <stop offset="0" stopColor="#71b9ff" stopOpacity="0.5" />
                <stop offset="1" stopColor="#71b9ff" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="760" height="900" fill="url(#signin-blue)" />
            <rect width="760" height="900" fill="url(#signin-grid)" />
            <circle cx="650" cy="105" r="290" fill="url(#signin-glow)" />
            <g
              fill="none"
              stroke="white"
              strokeOpacity="0.16"
              strokeWidth="1.2"
            >
              <path d="M-40 710C130 580 178 836 342 704S561 591 810 700" />
              <path d="M-40 728C130 598 178 854 342 722S561 609 810 718" />
              <path d="M-40 746C130 616 178 872 342 740S561 627 810 736" />
              <path d="M-40 764C130 634 178 890 342 758S561 645 810 754" />
              <path d="M470 0C530 130 631 147 760 201" />
              <path d="M490 0C550 130 651 147 780 201" />
              <path d="M510 0C570 130 671 147 800 201" />
            </g>
          </svg>

          <div className="relative z-10 w-full max-w-[560px] rounded-[1.5rem] border border-white/40 bg-white/[0.06] px-6 py-6 shadow-2xl shadow-blue-950/20 backdrop-blur-sm xl:rounded-[2rem] xl:px-10 xl:py-9 2xl:px-12 2xl:py-10">
            <div className="relative mb-5 flex h-20 items-center justify-center xl:mb-7 xl:h-24 2xl:h-28">
              <div className="absolute size-20 rounded-full border border-white/20 xl:size-24 2xl:size-28" />
              <div className="absolute size-14 rounded-full border border-white/30 xl:size-16 2xl:size-20" />
              <svg
                aria-hidden="true"
                viewBox="0 0 160 160"
                className="relative size-16 text-blue-100 xl:size-20 2xl:size-24"
              >
                <g
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="2"
                >
                  <path d="M80 10v140M10 80h140M30.5 30.5l99 99M129.5 30.5l-99 99" />
                  <path d="M65 13l15 67 15-67M147 65L80 80l67 15M95 147L80 80l-15 67M13 95l67-15-67-15" />
                </g>
                <circle cx="80" cy="80" r="4" fill="white" />
              </svg>
            </div>

            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-100">
              GenAnnotate workspace
            </p>
            <h2
              id="brand-message"
              className="mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.04em] xl:mt-4 xl:text-4xl 2xl:text-5xl"
            >
              Research gets
              <br />
              clearer when
              <br />
              <span className="text-blue-200">work is shared.</span>
            </h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-blue-50/90 xl:mt-5 xl:text-base xl:leading-7">
              Keep your data organized, your annotations thoughtful, and your
              review process connected.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 xl:mt-7">
              {["Organize", "Annotate", "Review"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
