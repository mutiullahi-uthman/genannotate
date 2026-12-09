import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://genannotate.gencurate.com/login",
      changeFrequency: "monthly",
      priority: 1,
    },
  ];
}
