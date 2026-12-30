import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import {
  CRAWLER_AGENT,
  isCrawler,
  LINK_PREVIEW_AGENT,
  WELCOME_AGENT,
} from "@/lib/crawlers";
import { CRAWLED_PAGES } from "@/lib/split-pages";
import vercel from "@/vercel.json";

const CRAWLERS = [
  "Mozilla/5.0 (compatible; ExaSearchBot/1.0; +https://crawler.exa.ai/)",
  "meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/143.0.0.0 Safari/537.36",
  "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)",
  "Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)",
  "python-requests/2.32.0",
  "curl/8.5.0",
];

const PEOPLE = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 9; CUBOT_X18_Plus) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 390.0.0.28.85",
];

const PREVIEWS = [
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "WhatsApp/2.23.20.0",
  "Twitterbot/1.0",
  "TelegramBot (like TwitterBot)",
  "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
];

describe("crawlers", () => {
  it("are told apart from people and link previews", () => {
    for (const agent of CRAWLERS) expect(isCrawler(agent), agent).toBe(true);
    for (const agent of [...PEOPLE, ...PREVIEWS])
      expect(isCrawler(agent), agent).toBe(false);
    expect(isCrawler(null)).toBe(false);
  });

  it("use patterns the host can match without lookarounds or named groups", () => {
    for (const pattern of [CRAWLER_AGENT, LINK_PREVIEW_AGENT, WELCOME_AGENT])
      expect(pattern).not.toMatch(/\(\?(?!:)/);
  });

  it("have their own version of each crawled page", () => {
    const pages = readdirSync("app/(crawler)/rastreador", {
      recursive: true,
      encoding: "utf8",
    })
      .filter((f) => f.endsWith("page.tsx"))
      .map((f) =>
        `/${f.replace(/\/page\.tsx$/, "")}`.replace(/\[(\w+)\]/g, ":$1"),
      );
    expect(pages.sort()).toEqual([...CRAWLED_PAGES].sort());
  });

  it("that drained the quotas are blocked in robots.txt, but not Google", () => {
    const rules = [robots().rules].flat();
    const blocked = rules.find((r) => r.disallow === "/")?.userAgent ?? [];
    expect(blocked).toEqual(
      expect.arrayContaining([
        "ExaSearchBot",
        "meta-webindexer",
        "SERankingBacklinksBot",
      ]),
    );
    expect(blocked).not.toContain("Googlebot");
  });

  describe("denied by the host before the site runs", () => {
    const [rule] = vercel.routes;
    const matches = (value: string, agent: string) =>
      new RegExp(`^${value}$`).test(agent);
    const denied = (agent: string, path = "/book/abc") =>
      new RegExp(rule.src).test(path) &&
      rule.has.every((h) => matches(h.value, agent)) &&
      !rule.missing.some((h) => matches(h.value, agent));

    it("follow the same patterns as the site", () => {
      expect(rule.mitigate).toEqual({ action: "deny" });
      expect(rule.has).toEqual([
        { type: "header", key: "user-agent", value: CRAWLER_AGENT },
      ]);
      expect(rule.missing).toEqual([
        { type: "header", key: "user-agent", value: WELCOME_AGENT },
      ]);
    });

    it("are the ones that spend CPU and bring no readers", () => {
      for (const agent of [
        "Mozilla/5.0 (compatible; ExaSearchBot/1.0; +https://crawler.exa.ai/)",
        "Mozilla/5.0 (compatible; ExaSearchBot-Images/1.0; +https://images.crawler.exa.ai)",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))",
        "Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)",
        "Mozilla/5.0 (compatible; ElevenlabsCrawler/1.0; +https://elevenlabs.io/docs/bots)",
        "Mozilla/5.0 (compatible; SomeNewBot/1.0)",
      ])
        for (const path of [
          "/",
          "/auth",
          "/book/abc",
          "/book/abc/opengraph-image-1hb5sr",
        ])
          expect(denied(agent, path), `${agent} ${path}`).toBe(true);
    });

    it("are never people, link previews, search engines or monitors", () => {
      for (const agent of [
        ...PEOPLE,
        ...PREVIEWS,
        "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/159.0.8154.58 Safari/537.36",
        "Googlebot-Image/1.0",
        "Mozilla/5.0 (compatible; Google-InspectionTool/1.0)",
        "PlayStore-Google",
        "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
        "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot",
        "SentryUptimeBot/1.0 (+http://docs.sentry.io/product/alerts/uptime-monitoring/)",
        "vercel-cron/1.0",
        "Dart/3.13 (dart:io)",
      ])
        expect(denied(agent), agent).toBe(false);
    });

    it("can still read robots.txt, and scripts can still use the API", () => {
      for (const path of [
        "/robots.txt",
        "/api/v1/me",
        "/api/app/v1",
        "/.well-known/assetlinks.json",
      ])
        expect(denied("python-requests/2.32.0", path), path).toBe(false);
    });
  });
});
