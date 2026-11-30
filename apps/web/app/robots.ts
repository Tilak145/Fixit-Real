import type { MetadataRoute } from "next";
import { PUBLIC_ADDRESS } from "@/lib/public-address";

/**
 * Where the sitemap is. Private and sign-in pages are not blocked here: they send
 * a "noindex" header (next.config.mjs), which a blocked search engine never sees.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/"],
    },
    sitemap: `${PUBLIC_ADDRESS}/sitemap.xml`,
  };
}