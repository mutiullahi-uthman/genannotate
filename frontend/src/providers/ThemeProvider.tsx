"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

export const themeOptions = [
  {
    id: "system",
    label: "Device default",
    description: "Follows your device's light or dark setting",
    group: "SRHIN",
  },
  {
    id: "srhin-light",
    label: "SRHIN Light",
    description: "Research blue and active green",
    mode: "light",
    group: "SRHIN",
  },
  {
    id: "srhin-dark",
    label: "SRHIN Dark",
    description: "Blue and green on slate",
    mode: "dark",
    group: "SRHIN",
  },
  {
    id: "midnight",
    label: "Stone",
    description: "Warm charcoal and quiet olive",
    mode: "dark",
    group: "More themes",
  },
  {
    id: "forest",
    label: "Forest",
    description: "Deep pine and soft leaf",
    mode: "dark",
    group: "More themes",
  },
] as const;

export type ThemeId = (typeof themeOptions)[number]["id"];
export type ThemeMode = "light" | "dark";

type ThemeContextValue = {
  theme: ThemeId;
  resolvedTheme: ThemeMode;
  setTheme: (theme: ThemeId) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "srhin-light",
  resolvedTheme: "light",
  setTheme: () => undefined,
  toggleTheme: () => undefined,
});

const THEME_KEY = "genannotate-theme";
const THEME_EVENT = "genannotate-theme-change";
const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)";

function isThemeId(value: string | null): value is ThemeId {
  return themeOptions.some((option) => option.id === value);
}

function getSnapshot(): ThemeId {
  let savedTheme: string | null;
  try {
    savedTheme = window.localStorage.getItem(THEME_KEY);
  } catch {
    return "system";
  }

  if (isThemeId(savedTheme)) {
    return savedTheme;
  }

  if (savedTheme === "light") {
    return "srhin-light";
  }
  if (savedTheme === "dark") {
    return "srhin-dark";
  }

  return "system";
}

function getServerSnapshot(): ThemeId {
  return "system";
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}

function subscribeToSystemTheme(onChange: () => void) {
  const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getSystemThemeSnapshot(): ThemeMode {
  return window.matchMedia(COLOR_SCHEME_QUERY).matches ? "dark" : "light";
}

function getServerSystemThemeSnapshot(): ThemeMode {
  return "light";
}

export function ThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const theme = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const systemTheme = useSyncExternalStore(
    subscribeToSystemTheme,
    getSystemThemeSnapshot,
    getServerSystemThemeSnapshot,
  );
  const selectedTheme = themeOptions.find((option) => option.id === theme)!;
  const resolvedTheme: ThemeMode =
    theme === "system" || !("mode" in selectedTheme)
      ? systemTheme
      : selectedTheme.mode;

  useEffect(() => {
    document.documentElement.dataset.theme =
      theme === "system"
        ? resolvedTheme === "dark"
          ? "srhin-dark"
          : "srhin-light"
        : theme;
    document.documentElement.classList.toggle(
      "dark",
      resolvedTheme === "dark",
    );
  }, [resolvedTheme, theme]);

  const setTheme = useCallback((nextTheme: ThemeId) => {
    window.localStorage.setItem(THEME_KEY, nextTheme);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "srhin-light" : "srhin-dark");
  }, [resolvedTheme, setTheme]);

  const value = useMemo(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      toggleTheme,
    }),
    [resolvedTheme, setTheme, theme, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
