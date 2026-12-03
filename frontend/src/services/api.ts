import { signOut } from "firebase/auth";
import axios from "axios";
import { toast } from "sonner";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";
import {
  announceApiReachable,
  announceApiUnreachable,
} from "@/lib/networkStatus";

const ACCESS_TOKEN_REFRESH_AGE_MS = 3 * 60 * 1000;

const configuredApiUrl =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ?? "";
export const apiBaseUrl = configuredApiUrl.endsWith("/api/v1")
  ? configuredApiUrl
  : `${configuredApiUrl}/api/v1`;

export const api = axios.create({
  baseURL: apiBaseUrl,
});

api.interceptors.request.use(async (config) => {
  if (typeof window !== "undefined") {
    const projectId = window.localStorage.getItem("active-project-id");
    if (projectId) {
      config.headers["X-Project-ID"] = projectId;
    }
  }
  if (isFirebaseConfigured()) {
    const user = getFirebaseAuth().currentUser;
    if (user) {
      const tokenResult = await user.getIdTokenResult();
      const tokenAge = Date.now() - Date.parse(tokenResult.issuedAtTime);
      const token =
        tokenAge >= ACCESS_TOKEN_REFRESH_AGE_MS
          ? await user.getIdToken(true)
          : tokenResult.token;
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    announceApiReachable();
    return response;
  },
  (error: unknown) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    if (axios.isAxiosError(error)) {
      if (!error.response) {
        announceApiUnreachable();
        return Promise.reject(error);
      }

      if (error.response?.status === 401 && isFirebaseConfigured()) {
        const auth = getFirebaseAuth();
        if (auth.currentUser) {
          void signOut(auth).catch(() => {
            toast.error("Could not sign out. Please try again.");
          });
        }
      }

      const detail = error.response?.data?.detail;
      const message =
        typeof detail === "string"
          ? detail
          : error.message || "The request could not be completed.";
      toast.error(message);
    } else {
      toast.error("An unexpected error occurred.");
    }

    return Promise.reject(error);
  },
);