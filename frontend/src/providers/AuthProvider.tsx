"use client";

import {
  User,
  onAuthStateChanged,
  signOut,
  type Auth as FirebaseAuth,
} from "firebase/auth";

import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";
import {
  getCurrentUser,
  syncCurrentUser,
  type AccountProfile,
  type UserRole,
} from "@/services/auth";
import {
  createProject as createProjectRequest,
  getMyProjects,
  type Project,
  type ProjectMembership,
} from "@/services/projects";

type UserProfile = AccountProfile & { role: UserRole };
const IDLE_TIMEOUT_MS = 5 * 60 * 1000;
const LAST_ACTIVITY_KEY = "auth-last-activity";

type AuthContextType = {
  user: User | null;
  profile: UserProfile | null;
  projects: ProjectMembership[];
  activeProject: ProjectMembership | null;
  loading: boolean;
  error: string | null;
  refreshProfile: () => void;
  selectProject: (projectId: string) => void;
  createProject: (name: string) => Promise<void>;
};

const AuthContext =
  createContext<AuthContextType>({
    user: null,
    profile: null,
    projects: [],
    activeProject: null,
    loading: true,
    error: null,
    refreshProfile: () => undefined,
    selectProject: () => undefined,
    createProject: async () => undefined,
  });

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] =
    useState<User | null>(null);

  const [profile, setProfile] =
    useState<UserProfile | null>(null);

  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [projects, setProjects] = useState<ProjectMembership[]>([]);
  const [activeProject, setActiveProject] =
    useState<ProjectMembership | null>(null);

  const queryClient = useQueryClient();

  const [loading, setLoading] =
    useState(isFirebaseConfigured());

  const [profileError, setProfileError] =
    useState<string | null>(null);

  useEffect(() => {
    let firebaseAuth: FirebaseAuth;
    try {
      firebaseAuth = getFirebaseAuth();
    } catch {
      queueMicrotask(() => setLoading(false));
      return;
    }

    const unsubscribe = onAuthStateChanged(
      firebaseAuth,
      async (firebaseUser) => {
        if (firebaseUser) {
          const savedActivity = Number(
            window.localStorage.getItem(LAST_ACTIVITY_KEY),
          );
          if (
            Number.isFinite(savedActivity) &&
            savedActivity > 0 &&
            Date.now() - savedActivity >= IDLE_TIMEOUT_MS
          ) {
            setLoading(true);
            try {
              await signOut(firebaseAuth);
            } catch {
              toast.error("Could not end the expired session. Please try again.");
              setLoading(false);
            }
            return;
          }
        }

        setUser(firebaseUser);
        if (!firebaseUser) {
          window.localStorage.removeItem(LAST_ACTIVITY_KEY);
          queryClient.clear();
          setAccount(null);
          setProfile(null);
          setProjects([]);
          setActiveProject(null);
          setProfileError(null);
          setLoading(false);
          return;
        }

        setLoading(true);
        setProfileError(null);
        try {
          await syncCurrentUser();
          const [currentAccount, availableProjects] = await Promise.all([
            getCurrentUser(),
            getMyProjects(),
          ]);
          const savedProjectId =
            window.localStorage.getItem("active-project-id");
          const selectedProject =
            availableProjects.find(
              (project) => project.id === savedProjectId,
            ) ?? availableProjects[0] ?? null;

          setAccount(currentAccount);
          setProjects(availableProjects);
          setActiveProject(selectedProject);
          setProfile(
            selectedProject
              ? { ...currentAccount, role: selectedProject.role }
              : null,
          );
          if (selectedProject) {
            window.localStorage.setItem(
              "active-project-id",
              selectedProject.id,
            );
          } else {
            window.localStorage.removeItem("active-project-id");
          }
        } catch (error) {
          setAccount(null);
          setProfile(null);
          setProjects([]);
          setActiveProject(null);
          setProfileError(
            error instanceof Error
              ? error.message
              : "Your account profile could not be loaded.",
          );
        } finally {
          setLoading(false);
        }
      }
    );

    return () => unsubscribe();
  }, [queryClient]);

  useEffect(() => {
    if (!user) return;

    let firebaseAuth: FirebaseAuth;
    try {
      firebaseAuth = getFirebaseAuth();
    } catch {
      return;
    }

    const savedActivity = Number(
      window.localStorage.getItem(LAST_ACTIVITY_KEY),
    );
    let lastActivity =
      Number.isFinite(savedActivity) && savedActivity > 0
        ? savedActivity
        : Date.now();
    let lastPersistedActivity = lastActivity;
    let timeout: number;

    if (!Number.isFinite(savedActivity) || savedActivity <= 0) {
      window.localStorage.setItem(
        LAST_ACTIVITY_KEY,
        String(lastActivity),
      );
    }

    const checkIdle = () => {
      const sharedActivity = Number(
        window.localStorage.getItem(LAST_ACTIVITY_KEY),
      );
      if (Number.isFinite(sharedActivity) && sharedActivity > 0) {
        lastActivity = Math.max(lastActivity, sharedActivity);
      }

      const remaining =
        lastActivity + IDLE_TIMEOUT_MS - Date.now();
      if (remaining > 0) {
        timeout = window.setTimeout(checkIdle, remaining);
        return;
      }

      void signOut(firebaseAuth).catch(() => {
        toast.error("Automatic sign-out failed. Please sign out manually.");
        timeout = window.setTimeout(checkIdle, 60_000);
      });
    };

    const recordActivity = () => {
      lastActivity = Date.now();
      if (lastActivity - lastPersistedActivity >= 5_000) {
        window.localStorage.setItem(
          LAST_ACTIVITY_KEY,
          String(lastActivity),
        );
        lastPersistedActivity = lastActivity;
      }
      window.clearTimeout(timeout);
      timeout = window.setTimeout(checkIdle, IDLE_TIMEOUT_MS);
    };

    const syncActivity = (event: StorageEvent) => {
      if (event.key !== LAST_ACTIVITY_KEY || !event.newValue) return;
      const sharedActivity = Number(event.newValue);
      if (!Number.isFinite(sharedActivity) || sharedActivity <= 0) return;
      lastActivity = Math.max(lastActivity, sharedActivity);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(
        checkIdle,
        Math.max(0, lastActivity + IDLE_TIMEOUT_MS - Date.now()),
      );
    };

    const activityEvents = [
      "pointerdown",
      "keydown",
      "mousemove",
      "scroll",
      "touchstart",
    ] as const;
    activityEvents.forEach((event) =>
      window.addEventListener(event, recordActivity, { passive: true }),
    );
    window.addEventListener("storage", syncActivity);
    checkIdle();

    return () => {
      window.clearTimeout(timeout);
      activityEvents.forEach((event) =>
        window.removeEventListener(event, recordActivity),
      );
      window.removeEventListener("storage", syncActivity);
    };
  }, [user]);

  const refreshProfile = () => {
    if (user) {
      setLoading(true);
      setProfileError(null);
      void syncCurrentUser()
        .then(async () => {
          const [currentAccount, availableProjects] = await Promise.all([
            getCurrentUser(),
            getMyProjects(),
          ]);
          const selectedProject =
            availableProjects.find(
              (project) => project.id === activeProject?.id,
            ) ?? availableProjects[0] ?? null;
          setAccount(currentAccount);
          setProjects(availableProjects);
          setActiveProject(selectedProject);
          setProfile(
            selectedProject
              ? { ...currentAccount, role: selectedProject.role }
              : null,
          );
        })
        .catch((error: unknown) => {
          setAccount(null);
          setProfile(null);
          setProjects([]);
          setActiveProject(null);
          setProfileError(
            error instanceof Error
              ? error.message
              : "Your account profile could not be loaded.",
          );
        })
        .finally(() => setLoading(false));
    }
  };

  const selectProject = (projectId: string) => {
    const selectedProject = projects.find(
      (project) => project.id === projectId,
    );
    if (!selectedProject || !account) return;

    window.localStorage.setItem("active-project-id", projectId);
    setActiveProject(selectedProject);
    setProfile({ ...account, role: selectedProject.role });
    queryClient.clear();
  };

  const addProject = async (name: string) => {
    const created: Project = await createProjectRequest(name);
    const fallbackMembership: ProjectMembership = {
      ...created,
      role: "ADMIN",
    };
    const availableProjects = await getMyProjects();
    const membership =
      availableProjects.find((project) => project.id === created.id) ??
      fallbackMembership;
    setProjects(
      availableProjects.length > 0
        ? availableProjects
        : [...projects, fallbackMembership],
    );
    setActiveProject(membership);
    if (account) {
      setProfile({ ...account, role: membership.role });
    }
    window.localStorage.setItem("active-project-id", membership.id);
    queryClient.clear();
  };

  const error = profileError;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        projects,
        activeProject,
        loading,
        error,
        refreshProfile,
        selectProject,
        createProject: addProject,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}