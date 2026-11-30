import { fileURLToPath } from "node:url";

/** @type {import("next").NextConfig} */
const config = {
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  // Private and sign-in pages stay out of search results. They are told apart by
  // this header, so robots.txt must let search engines read them to see it.
  async headers() {
    const pages = ["/admin/:path*", "/account/:path*", "/pro/:path*", "/login", "/register", "/forgot-password", "/reset-password"];
    return pages.map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }));
  },
  webpack(webpackConfig) {
    webpackConfig.module.rules.push({
      test: /[\\/]app[\\/](?:spk-theme\.css|spk-design-theme\.mjs)$/u,
      enforce: "pre",
      use: [{ loader: fileURLToPath(new URL("./spk-design-loader.cjs", import.meta.url)) }],
    });
    return webpackConfig;
  },
};

export default config;
