import type { NextConfig } from "next";
import { CRAWLER_AGENT, LINK_PREVIEW_AGENT } from "./lib/crawlers";
import { CRAWLED_PAGES, SPLIT_PAGES } from "./lib/split-pages";
import { withSentryConfig } from "@sentry/nextjs/config";

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const sessionCookies = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
].map((key) => ({ type: "cookie" as const, key }));

const logado = (path: string) => (path === "/" ? "/logado" : `/logado${path}`);

const userAgent = (value: string) => ({
  type: "header" as const,
  key: "user-agent",
  value,
});

const fromCrawlers = {
  has: [userAgent(CRAWLER_AGENT)],
  missing: [userAgent(LINK_PREVIEW_AGENT)],
};

const forCrawlers = (path: string) => `/rastreador${path}`;

const nextConfig: NextConfig = {
  cacheComponents: true,
  // In-memory entries are per instance and miss tag expiry from others, so a prerender could bake removed content.
  cacheMaxMemorySize: process.env.NODE_ENV === "production" ? 0 : undefined,
  async rewrites() {
    return {
      beforeFiles: [
        ...SPLIT_PAGES.flatMap((source) =>
          sessionCookies.map((cookie) => ({
            source,
            has: [cookie],
            destination: logado(source),
          })),
        ),
        ...CRAWLED_PAGES.map((source) => ({
          source,
          ...fromCrawlers,
          destination: forCrawlers(source),
        })),
        ...["/book", "/author"].map((path) => ({
          source: `${path}/:id/:image(opengraph-image[^/]*)`,
          ...fromCrawlers,
          destination: "/opengraph-image",
        })),
      ],
      afterFiles: [],
      fallback: sessionCookies.map((cookie) => ({
        source: "/:path((?!_next/|api/).*)",
        has: [cookie],
        destination: "/pagina-nao-encontrada",
      })),
    };
  },
  async redirects() {
    return [
      { source: "/lists", destination: "/listas", permanent: true },
      ...SPLIT_PAGES.map((path) => ({
        source: logado(path),
        missing: sessionCookies,
        destination: path,
        permanent: false,
      })),
      ...CRAWLED_PAGES.map((path) => ({
        source: forCrawlers(path),
        missing: [userAgent(CRAWLER_AGENT)],
        destination: path,
        permanent: false,
      })),
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  outputFileTracingIncludes: {
    "/**/*": ["./assets/fonts/**/*"],
    "/api/me/challenges/*/story": ["./public/trophies/color.svg"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "books.google.com",
        pathname: "/books/**",
      },
      {
        protocol: "https",
        hostname: "covers.openlibrary.org",
        pathname: "/b/**",
      },
      {
        protocol: "https",
        hostname: "covers.openlibrary.org",
        pathname: "/a/**",
      },
      {
        protocol: "https",
        hostname: "images.isbndb.com",
        pathname: "/covers/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  telemetry: false,
});
