"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  API_REACHABLE_EVENT,
  API_UNREACHABLE_EVENT,
  classifyConnectionQuality,
  type ConnectionQuality,
} from "@/lib/networkStatus";
import { apiBaseUrl } from "@/services/api";

const PROBE_INTERVAL_MS = 30_000;
const PROBE_TIMEOUT_MS = 5_000;

const statusLabels: Record<ConnectionQuality, string> = {
  checking: "Checking connection",
  good: "Connection: Good",
  medium: "Connection: Medium",
  low: "Connection: Low",
  offline: "Offline",
};

const statusStyles: Record<ConnectionQuality, string> = {
  checking:
    "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300",
  good: "border-emerald-300 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300",
  medium:
    "border-amber-300 text-amber-800 dark:border-amber-800 dark:text-amber-300",
  low: "border-orange-300 text-orange-800 dark:border-orange-800 dark:text-orange-300",
  offline: "border-red-300 text-red-800 dark:border-red-800 dark:text-red-300",
};

export default function NetworkStatus() {
  const [quality, setQuality] = useState<ConnectionQuality>("checking");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const qualityRef = useRef(quality);
  const activeProbe = useRef<AbortController | null>(null);

  useEffect(() => {
    qualityRef.current = quality;
  }, [quality]);

  const probe = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setQuality("offline");
      setLatencyMs(null);
      return;
    }
    if (activeProbe.current) return;

    const controller = new AbortController();
    activeProbe.current = controller;
    const timeout = window.setTimeout(
      () => controller.abort(),
      PROBE_TIMEOUT_MS,
    );
    const startedAt = performance.now();

    try {
      const response = await fetch(`${apiBaseUrl}/health`, {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Health check returned ${response.status}`);
      }

      const latency = performance.now() - startedAt;
      setLatencyMs(latency);
      setQuality(classifyConnectionQuality(latency));
    } catch {
      if (controller.signal.aborted && activeProbe.current !== controller) {
        return;
      }
      setLatencyMs(null);
      setQuality(navigator.onLine ? "low" : "offline");
    } finally {
      window.clearTimeout(timeout);
      if (activeProbe.current === controller) {
        activeProbe.current = null;
      }
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      void probe();
    };
    const handleOffline = () => {
      activeProbe.current?.abort();
      setLatencyMs(null);
      setQuality("offline");
    };
    const handleApiUnreachable = () => {
      setLatencyMs(null);
      setQuality(navigator.onLine ? "low" : "offline");
    };
    const handleApiReachable = () => {
      if (
        qualityRef.current === "low" ||
        qualityRef.current === "offline"
      ) {
        void probe();
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener(API_UNREACHABLE_EVENT, handleApiUnreachable);
    window.addEventListener(API_REACHABLE_EVENT, handleApiReachable);
    const initialProbe = window.setTimeout(() => {
      void probe();
    }, 0);

    const interval = window.setInterval(() => {
      void probe();
    }, PROBE_INTERVAL_MS);

    return () => {
      window.clearTimeout(initialProbe);
      window.clearInterval(interval);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener(API_UNREACHABLE_EVENT, handleApiUnreachable);
      window.removeEventListener(API_REACHABLE_EVENT, handleApiReachable);
      const controller = activeProbe.current;
      activeProbe.current = null;
      controller?.abort();
    };
  }, [probe]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex min-h-8 items-center gap-2 rounded-full border bg-surface px-3 py-1 text-xs font-medium ${statusStyles[quality]}`}
      title={
        latencyMs === null
          ? statusLabels[quality]
          : `${statusLabels[quality]} · ${Math.round(latencyMs)} ms to API`
      }
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${
          quality === "good"
            ? "bg-emerald-500"
            : quality === "medium"
              ? "bg-amber-500"
              : quality === "low"
                ? "bg-orange-500"
                : quality === "offline"
                  ? "bg-red-500"
                  : "animate-pulse bg-slate-400"
        }`}
      />
      {statusLabels[quality]}
    </div>
  );
}
