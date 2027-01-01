import { expect, test } from "@playwright/test";
import { BOOK, signUp } from "./helpers";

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

test("a visitor goes from the footer to a theme and on to a book", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("footer").getByRole("link", { name: "Temas" }).click();
  await expect(page).toHaveURL(/\/temas$/);
  await page.locator("main").getByRole("link", { name: "Poesia" }).click();
  await expect(page).toHaveURL(/\/temas\/poesia$/);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Livros de poesia brasileira",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Toda Poesia/ })).toHaveAttribute(
    "href",
    /^\/book\//,
  );
  await expect(
    page.locator("main").getByRole("link", { name: "Criar minha conta" }),
  ).toHaveAttribute("href", /next=%2Ftemas%2Fpoesia/);
});

test("theme pages are indexable, have a share image and a real 404", async ({
  page,
  request,
}) => {
  await page.goto("/temas/livros-curtos");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/temas\/livros-curtos$/,
  );
  const og = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  const image = await request.get(og!);
  expect(image.headers()["content-type"]).toBe("image/jpeg");
  expect((await image.body()).length).toBeGreaterThan(20_000);
  expect((await request.get("/temas/nao-existe")).status()).toBe(404);
});

test("the old address of the lists leads to the lists page", async ({
  page,
}) => {
  await page.goto("/lists");
  await expect(page).toHaveURL(/\/listas$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /^Listas de livros/ }),
  ).toBeVisible();
});

test("a visitor pastes a list from Skoob and finds it waiting after signing up", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator("footer")
    .getByRole("link", { name: "Vir do Skoob" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Traga sua estante do Skoob" }),
  ).toBeVisible();
  const load = page.getByRole("button", { name: "Levar para o Trapiche" });
  await load.click();
  await expect(
    page.getByText("Cole ou digite pelo menos um livro."),
  ).toBeVisible();
  await page
    .getByLabel(/Um livro por linha/)
    .fill(
      "Torto Arado - Itamar Vieira Junior ★★★★★\nQuero ler:\nVidas Secas - Graciliano Ramos",
    );
  await expect(page.getByText("2 livros a bordo")).toBeVisible();
  await load.click();
  await expect(page).toHaveURL(/\/auth\?.*next=%2Fimportar/);

  await signUp(page);
  await page.goto("/importar");
  await expect(page.getByText("2 livros prontos para importar")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Importar 2 livros" }),
  ).toBeVisible();
  await page.goto("/skoob");
  await page.getByLabel(/Um livro por linha/).fill("Dom Casmurro");
  await load.click();
  await expect(page).toHaveURL(/\/importar$/);
});

test("a visitor tries a challenge and starts it after signing up", async ({
  page,
}) => {
  await page.goto("/desafios");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/desafios$/,
  );
  await page.locator("label", { hasText: /^Leve/ }).click();
  await page.getByRole("button", { name: "Terminei um livro" }).click();
  await expect(page.getByText("Troféu de bronze conquistado!")).toBeVisible();
  const card = page.getByRole("link", { name: /^Um livro por mês/ });
  await expect(card).toHaveAttribute(
    "href",
    /mode=register&next=%2Fdesafios%3Fcomecar%3Dmensal/,
  );

  await signUp(page);
  await page.goto("/desafios?comecar=mensal");
  await expect(
    page.getByRole("dialog", { name: "Um livro por mês" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Começar desafio" }).click();
  await expect(page.getByText("Desafio criado. Boa sorte!")).toBeVisible();
  await expect(page).toHaveURL(/\/desafios$/);
});

test("the search page offers themes and books before any search", async ({
  page,
}) => {
  await page.goto("/search");
  await expect(
    page.getByRole("heading", { level: 1, name: "O que você quer ler?" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Livros curtos" }).click();
  await expect(page).toHaveURL(/\/temas\/livros-curtos$/);
});
