import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const hit = (id: string, title: string) => ({
  id,
  title,
  authors: ["J. K. Rowling"],
  year: "2017",
  publisher: null,
  coverUrl: null,
  editions: 2,
});

const RESULTS = {
  items: [hit("OL9000001M", "Livro um"), hit("OL9000002M", "Livro dois")],
  authors: [{ name: "Joana Rolim", works: 3 }],
  google: [hit("gggggggggggg", "Livro do Google")],
  readers: [hit("TRAAAAAAAAAAAAAA", "Livro de leitor")],
  degraded: false,
};

async function mockSearch(
  page: Page,
  answer: (q: string, call: number) => object = () => RESULTS,
  delay = 0,
) {
  let calls = 0;
  await page.route("**/api/books/search?*", async (route) => {
    const q = new URL(route.request().url()).searchParams.get("q")!;
    const body = answer(q, ++calls);
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await route.fulfill({ json: body }).catch(() => null);
  });
}

async function openHome(page: Page) {
  await page.goto("/privacidade", { waitUntil: "networkidle" });
  return page.getByRole("combobox", { name: "Buscar livros" });
}

test("the field is a named combobox that announces results", async ({
  page,
}) => {
  await mockSearch(page);
  const input = await openHome(page);
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await input.pressSequentially("livro");
  const list = page.getByRole("listbox", { name: "Resultados da busca" });
  await expect(list).toBeVisible();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await expect(input).toHaveAttribute(
    "aria-controls",
    (await list.getAttribute("id"))!,
  );
  await expect(
    page.getByRole("status").filter({ hasText: "5 resultados para livro" }),
  ).toHaveCount(1);

  await input.press("ArrowDown");
  await input.press("ArrowDown");
  const option = page.getByRole("option", { name: /Livro um/ });
  await expect(option).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute(
    "aria-activedescendant",
    (await option.getAttribute("id"))!,
  );
  const { violations } = await new AxeBuilder({ page })
    .include("header")
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`),
  ).toEqual([]);
  await input.press("Enter");
  await expect(page).toHaveURL(/\/book\/OL9000001M/);
});

test("Enter never opens an item from an older search", async ({ page }) => {
  await mockSearch(page);
  const input = await openHome(page);
  await input.pressSequentially("harry");
  await expect(page.getByRole("option", { name: /Livro um/ })).toBeVisible();
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  await input.pressSequentially(" potter");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=harry%20potter/);
});

test("Enter ignores the item under a mouse that is not moving", async ({
  page,
}) => {
  await mockSearch(page);
  const input = await openHome(page);
  const box = (await input.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + box.height + 80);
  await input.focus();
  await input.pressSequentially("duna");
  await expect(page.getByRole("option", { name: /Livro um/ })).toBeVisible();
  await expect(page.locator("[role=option][aria-selected=true]")).toHaveCount(
    0,
  );
  await input.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=duna/);
});

test("Escape closes the list and a late answer does not reopen it", async ({
  page,
}) => {
  await mockSearch(page, undefined, 800);
  const input = await openHome(page);
  await input.pressSequentially("duna");
  await expect(page.getByText("Buscando “duna”…")).toBeVisible();
  const answered = page.waitForResponse("**/api/books/search?*");
  await input.press("Escape");
  await answered;
  await page.waitForTimeout(300);
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(input).toBeFocused();
  await input.press("ArrowDown");
  await expect(page.getByRole("listbox")).toBeVisible();
});

test("Escape before the search starts keeps the list closed", async ({
  page,
}) => {
  await mockSearch(page);
  const input = await openHome(page);
  const answered = page.waitForResponse("**/api/books/search?*");
  await input.pressSequentially("duna");
  await input.press("Escape");
  await answered;
  await page.waitForTimeout(300);
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("a source that is down shows an outage and can be retried", async ({
  page,
}) => {
  const empty = { items: [], authors: [], google: [], readers: [] };
  await mockSearch(page, (_, call) =>
    call === 1
      ? { ...empty, degraded: true }
      : call === 2
        ? { ...empty, readers: RESULTS.readers, degraded: true }
        : RESULTS,
  );
  const input = await openHome(page);
  await input.pressSequentially("duna");
  const outage = page.getByText("A busca está fora do ar agora.");
  const retry = page.getByRole("button", { name: "Tentar de novo" });
  await expect(outage).toBeVisible();
  await expect(page.getByText(/Nada encontrado/)).toHaveCount(0);
  await retry.click();
  await expect(
    page.getByRole("option", { name: /Livro de leitor/ }),
  ).toBeVisible();
  await expect(outage).toBeVisible();
  await retry.click();
  await expect(page.getByRole("option", { name: /Livro um/ })).toBeVisible();
  await expect(outage).toHaveCount(0);
});

test("without a camera the reader can type the ISBN", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("no camera", "NotFoundError"));
  });
  await page.route("**/api/books/isbn/*", (route) =>
    route.fulfill({ json: { isbn: "9788535908770", id: "OL9000001M" } }),
  );
  await openHome(page);
  await page.getByRole("button", { name: "Escanear código de barras" }).click();
  const field = page.getByRole("dialog").getByRole("textbox", { name: /ISBN/ });
  await expect(field).toBeFocused();
  await expect(page.getByText(/Aponte para o código/)).toHaveCount(0);
  await page.keyboard.type("978-85-359-0877-1");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Esse ISBN não confere/)).toBeVisible();
  await field.fill("978-85-359-0877-0");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/book\/OL9000001M/);
});
