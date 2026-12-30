const CRAWLERS = [
  "crawl",
  "spider",
  "slurp",
  "scrap",
  "indexer",
  "archiver",
  "externalagent",
  "externalfetcher",
  "youbot",
  "seranking",
  "bytedance",
  "googleother",
  "google-inspectiontool",
  "mediapartners",
  "bingpreview",
  "python",
  "curl/",
  "wget",
  "go-http",
  "httpclient",
  "axios",
  "node-fetch",
  "guzzle",
  "java/",
];

const LINK_PREVIEWS = [
  "facebookexternalhit",
  "whatsapp",
  "twitterbot",
  "slackbot",
  "telegrambot",
  "discordbot",
  "linkedinbot",
  "pinterestbot",
  "redditbot",
  "skypeuripreview",
  "cardyb",
];

const WELCOME = [
  "google",
  "bing",
  "duckduckbot",
  "applebot",
  "oai-searchbot",
  "chatgpt-user",
  "perplexity",
  "sentry",
  "vercel",
];

// Header rules in next.config accept no flags or lookarounds, so each letter spells out both cases.
const anyCase = (word: string) =>
  word.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);

const containing = (parts: string[]) => `.*(?:${parts.join("|")}).*`;

// "Cubot" is a phone brand.
const NAMED_BOT = `[^uU]${anyCase("bot")}`;

export const CRAWLER_AGENT = containing([NAMED_BOT, ...CRAWLERS.map(anyCase)]);
export const LINK_PREVIEW_AGENT = containing(LINK_PREVIEWS.map(anyCase));
export const WELCOME_AGENT = containing(
  [...WELCOME, ...LINK_PREVIEWS].map(anyCase),
);

const crawler = new RegExp(`^${CRAWLER_AGENT}$`);
const linkPreview = new RegExp(`^${LINK_PREVIEW_AGENT}$`);

export const isCrawler = (userAgent: string | null) =>
  userAgent != null && crawler.test(userAgent) && !linkPreview.test(userAgent);
