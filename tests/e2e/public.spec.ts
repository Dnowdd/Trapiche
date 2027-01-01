import { expect, test } from "@playwright/test";
import { BOOK } from "./helpers";

test("home exposes SEO metadata, structured data and the manifest", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Trapiche/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /opengraph-image/,
  );
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  const ld = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  expect(JSON.parse(ld!)[0]["@type"]).toBe("WebSite");

  const manifest = await request.get("/manifest.webmanifest");
  expect((await manifest.json()).short_name).toBe("Trapiche");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /importar");
});

test("book page has rich metadata, a working OG image and quotes", async ({
  page,
  request,
}) => {
  await page.goto(`/book/${BOOK}`);
  await expect(page.getByRole("heading", { name: "Citações" })).toBeVisible();
  const ld = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  expect(JSON.parse(ld!)[0]["@type"]).toBe("Book");
  const og = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  const image = await request.get(og!);
  expect(image.headers()["content-type"]).toBe("image/jpeg");
  expect((await image.body()).length).toBeGreaterThan(20_000);
});

test("visitors see a 404 for unknown pages and a login for private ones", async ({
  page,
}) => {
  const res = await page.goto("/esta-pagina-nao-existe");
  expect(res?.status()).toBe(404);
  await expect(
    page.locator("header").getByRole("link", { name: "Criar conta" }),
  ).toBeVisible();
  await page.goto("/importar");
  await expect(page).toHaveURL(/\/auth\?next=%2Fimportar/);
});

test("responses carry the security headers", async ({ request }) => {
  for (const path of ["/", "/api/books?limit=1"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=(self)");
  }
});

test("the landing scenes advance alone, pause and play the chat", async ({
  page,
}) => {
  await page.goto("/");
  const tabs = page.getByRole("tablist", { name: "Por dentro do Trapiche" });
  const tab = (name: RegExp) => tabs.getByRole("tab", { name });
  await tabs.scrollIntoViewIfNeeded();
  await expect(tab(/^Um diário/)).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Pausar as cenas" }).click();
  await tab(/^Alguém para pedir dica/).click();
  await expect(page.getByText("Guardado em Quero ler")).toBeVisible();
  await expect(tab(/^Alguém/)).toHaveAttribute("aria-selected", "true");
});

test("the about page is indexable and linked from the footer and the sitemap", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.locator("footer").getByRole("link", { name: "Sobre" }).click();
  await expect(page).toHaveURL(/\/sobre$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "O que é o Trapiche" }),
  ).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "index, follow",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/sobre$/,
  );
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/sobre<");
});
