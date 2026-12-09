import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/login",
      disallow: [
        "/dashboard",
        "/assignments",
        "/codebooks",
        "/datasets",
        "/exports",
        "/guidelines",
        "/queue",
        "/reports",
        "/review",
        "/users",
      ],
    },
    sitemap: "https://genannotate.gencurate.com/sitemap.xml",
  };
}
