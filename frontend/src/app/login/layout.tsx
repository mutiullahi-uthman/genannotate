import type { Metadata } from "next";

const description =
  "Sign in to GenAnnotate, the collaborative workspace for organizing research datasets, annotating records, and reviewing results.";

export const metadata: Metadata = {
  title: { absolute: "GenAnnotate | Collaborative Research Annotation" },
  description,
  alternates: {
    canonical: "/login",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/login",
    siteName: "GenAnnotate",
    title: "GenAnnotate | Collaborative Research Annotation",
    description,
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
    description,
    images: ["/og-image.png"],
  },
};

export default function LoginLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
