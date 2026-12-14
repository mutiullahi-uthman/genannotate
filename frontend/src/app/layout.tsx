import { Suspense } from "react";
import "./globals.css";

import type { Metadata } from "next";
import Providers from "@/providers";
import AppShell from "@/components/layout/AppShell";
import { PageSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  metadataBase: new URL("https://genannotate.gencurate.com"),
  title: {
    default: "GenAnnotate | Collaborative Research Annotation",
    template: "%s | GenAnnotate",
  },
  description:
    "Organize research datasets, collaborate on annotations, and review results in one secure workspace.",
  applicationName: "GenAnnotate",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "GenAnnotate",
    title: "GenAnnotate | Collaborative Research Annotation",
    description:
      "Organize research datasets, collaborate on annotations, and review results in one secure workspace.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "GenAnnotate, a collaborative research annotation workspace",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "GenAnnotate | Collaborative Research Annotation",
    description:
      "Organize research datasets, collaborate on annotations, and review results in one secure workspace.",
    images: ["/og-image.png"],
  },
  robots: {
    index: false,
    follow: false,
  },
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
      } else if (
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      ) {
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