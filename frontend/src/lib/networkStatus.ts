export const API_REACHABLE_EVENT = "genannotate:api-reachable";
export const API_UNREACHABLE_EVENT = "genannotate:api-unreachable";

export type ConnectionQuality = "checking" | "good" | "medium" | "low" | "offline";

export function classifyConnectionQuality(
  latencyMs: number,
): Exclude<ConnectionQuality, "checking" | "offline"> {
  if (latencyMs < 500) return "good";
  if (latencyMs < 1500) return "medium";
  return "low";
}

export function announceApiReachable() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(API_REACHABLE_EVENT));
  }
}

export function announceApiUnreachable() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(API_UNREACHABLE_EVENT));
  }
}
