import { Suspense } from "react";
import "./globals.css";

import type { Metadata } from "next";
import Providers from "@/providers";
import AppShell from "@/components/layout/AppShell";
import { PageSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "GenAnnotate",
  description: "Collaborative annotation workspace",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const themeScript = `
    (function () {
      var saved = null;
      try {
        var key = "genannotate-theme";
        saved = localStorage.getItem(key);
      } catch (_) {}

      var theme;
      if (saved === "srhin-light" || saved === "srhin-dark" ||
          saved === "midnight" || saved === "forest") {
        theme = saved;
      } else if (saved === "light") {
        theme = "srhin-light";
      } else if (saved === "dark") {
        theme = "srhin-dark";
      } else {
        theme = "srhin-light";
      }

      var dark = theme === "srhin-dark" ||
        theme === "midnight" ||
        theme === "forest";

      document.documentElement.dataset.theme = theme;
      document.documentElement.classList.toggle("dark", dark);
    })();
  `;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>
          <Suspense fallback={<PageSkeleton />}>
            <AppShell>{children}</AppShell>
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}