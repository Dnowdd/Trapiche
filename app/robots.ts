import type { MetadataRoute } from "next";

const BLOCKED_CRAWLERS = [
  "ClaudeBot",
  "anthropic-ai",
  "GPTBot",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "Amazonbot",
  "Bytespider",
  "meta-externalagent",
  "FacebookBot",
  "cohere-ai",
  "cohere-training-data-crawler",
  "Diffbot",
  "omgili",
  "Timpibot",
  "ImagesiftBot",
  "ExaSearchBot",
  "meta-webindexer",
  "SERankingBacklinksBot",
];

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return {
    rules: [
      { userAgent: BLOCKED_CRAWLERS, disallow: "/" },
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/profile",
          "/admin",
          "/suporte",
          "/desafios",
          "/notificacoes",
          "/desenvolvedores",
          "/importar",
          "/auth",
          "/*?visitante=",
          "/search?",
        ],
      },
    ],
    sitemap: new URL("/sitemap.xml", base).toString(),
  };
}
