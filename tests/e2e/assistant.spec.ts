import { expect, test, type Page, type Request } from "@playwright/test";
import pg from "pg";
import { BOOK, signUp, uniqueUser } from "./helpers";

const DB =
  process.env.E2E_DATABASE_URL ??
  "postgresql://postgres:test@localhost:54329/trapiche_dev";

async function sql(query: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: DB });
  await client.connect();
  try {
    return (await client.query(query, values)).rows;
  } finally {
    await client.end();
  }
}

test("the assistant proposes a change and applies it after confirmation", async ({
  page,
}) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: /Abrir o Prático/ }).click();
  const panel = page.getByRole("dialog", { name: /Prático/ });
  await expect(panel.getByText(/Oi, Leitora/)).toBeVisible();
  await panel.getByRole("button", { name: "Colocar na minha pilha" }).click();
  await expect(panel.getByText("Colocar em “Quero ler”")).toBeVisible();
  await expect(
    panel.getByText("Deixei pronto para você confirmar."),
  ).toBeVisible();

  const before = await sql(
    `select ub.status from "UserBook" ub join "User" u on u.id = ub."userId" where u.handle = $1`,
    [user.handle],
  );
  expect(before).toEqual([]);

  await panel.getByRole("button", { name: "Confirmar" }).click();
  await expect(
    panel.getByText("Está na sua pilha de “Quero ler”."),
  ).toBeVisible();
  const [row] = await sql(
    `select ub.status from "UserBook" ub join "User" u on u.id = ub."userId" where u.handle = $1`,
    [user.handle],
  );
  expect(row.status).toBe("WANT");

  const input = panel.getByLabel("Mensagem para o Prático");
  await input.fill("O que tem na minha estante?");
  await input.press("Enter");
  await expect(
    panel.getByText(/marque “Usar os dados da minha conta”/),
  ).toBeVisible();

  const consent = panel.getByRole("checkbox", {
    name: "Usar os dados da minha conta",
  });
  await expect(consent).not.toBeChecked();
  await consent.check();
  await expect(
    page.getByText("O Prático agora usa os dados da sua conta."),
  ).toBeVisible();
  const [prefs] = await sql(
    `select "assistantShareData" from "User" where handle = $1`,
    [user.handle],
  );
  expect(prefs.assistantShareData).toBe(true);

  await input.fill("O que tem na minha estante?");
  await input.press("Enter");
  const covers = panel.getByRole("region", { name: "Da sua estante" });
  await expect(covers.getByRole("link").first()).toHaveAttribute(
    "href",
    `/book/${BOOK}`,
  );
  await expect(covers.getByText("Quero ler")).toBeVisible();
  await expect(panel.getByText("Quer que eu sugira o próximo?")).toBeVisible();

  await panel.getByRole("button", { name: "Fechar" }).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole("button", { name: /Abrir o Prático/ }).click();
  await expect(
    page
      .getByRole("dialog", { name: /Prático/ })
      .getByText("O que tem na minha estante?")
      .first(),
  ).toBeVisible();
  await expect(
    page
      .getByRole("dialog", { name: /Prático/ })
      .getByRole("checkbox", { name: "Usar os dados da minha conta" }),
  ).toBeChecked();
});

test("data sharing can be turned on before the first message", async ({
  page,
}) => {
  await signUp(page);
  await page.goto("/assistente");
  const consent = page.getByRole("checkbox", {
    name: /Usar os dados da minha conta/,
  });
  await expect(consent).not.toBeChecked();
  await expect(
    page.getByRole("button", { name: "Romances brasileiros para começar" }),
  ).toBeVisible();
  await consent.check();
  await expect(
    page.getByRole("button", { name: "O que eu leio depois?" }),
  ).toBeVisible();
  await expect(
    page.getByText("O Prático agora usa os dados da sua conta."),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: /Usar os dados da minha conta/ }),
  ).toBeChecked();
});

test("conversations are listed, reopened and deleted on the assistant page", async ({
  page,
}) => {
  await signUp(page);
  await page.goto("/assistente");
  await page.getByLabel("Mensagem para o Prático").fill("Oi, quem é você?");
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByText(/Sou o Prático em modo de teste/)).toBeVisible();
  await expect(page).toHaveURL(/\/assistente\?c=/);

  const threads = page.getByRole("navigation", { name: "Conversas" });
  await expect(
    threads.getByRole("button", { name: "Oi, quem é você?", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Nova conversa" }).click();
  await expect(page.getByText(/Oi, Leitora/)).toBeVisible();
  await threads
    .getByRole("button", { name: "Oi, quem é você?", exact: true })
    .click();
  await expect(page.getByText(/Sou o Prático em modo de teste/)).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await threads
    .getByRole("button", { name: "Apagar a conversa “Oi, quem é você?”" })
    .click();
  await expect(page.getByText("Conversa apagada.")).toBeVisible();
  await expect(
    page.getByText("Suas conversas aparecem aqui. Só você vê."),
  ).toBeVisible();
});

test("a failed answer can be retried", async ({ page }) => {
  await signUp(page);
  await page.goto("/assistente");
  await page.getByLabel("Mensagem para o Prático").fill("simule um erro");
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByRole("log").getByRole("alert")).toContainText(
    "se perdeu no caminho",
  );
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByRole("log").getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("log").getByText("simule um erro", { exact: true }),
  ).toHaveCount(1);
  const id = new URL(page.url()).searchParams.get("c");
  const [row] = await sql(
    `select count(*)::int as n from "AssistantMessage" where "threadId" = $1`,
    [id],
  );
  expect(row.n).toBe(1);
});

const input = (page: Page) => page.getByLabel("Mensagem para o Prático");

async function ask(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press("Enter");
}

const isAction = (r: Request) =>
  r.method() === "POST" && Boolean(r.headers()["next-action"]);

test("a question from the home page is not lost to an old conversation", async ({
  page,
}) => {
  await signUp(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Abrir o Prático/ }).click();
  await ask(page, "Conversa antiga");
  await expect(page.getByText(/modo de teste/)).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.reload();
  await page
    .getByRole("button", { name: "Como está meu ano de leitura?" })
    .click();
  const panel = page.getByRole("dialog", { name: /Prático/ });
  await expect(panel.getByText(/modo de teste/)).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(
    panel.getByText("Como está meu ano de leitura? Quero os números"),
  ).toBeVisible();
  await expect(panel.getByText("Conversa antiga")).toHaveCount(0);
});

test("a long answer keeps the message box on a phone screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page);
  await page.goto("/assistente");
  await ask(page, "Quero uma resposta longa");
  await expect(page.getByText(/Parágrafo 30/)).toBeInViewport();
  await expect(input(page)).toBeInViewport();
});

test("confirming a card does not cut the answer being written", async ({
  page,
}) => {
  await signUp(page);
  await page.goto("/assistente");
  await ask(page, "Crie uma meta para mim");
  await expect(
    page.getByText("Deixei pronto para você confirmar."),
  ).toBeVisible();
  await ask(page, "Agora responda devagar");
  await expect(page.getByText(/resposta bem devagar/)).toBeVisible();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Meta definida. Bora!")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar" })).toBeVisible();
  const text = await page.getByText(/resposta bem devagar/).innerText();
  expect(text.match(/devagar/g)).toHaveLength(12);
});

test("a dropped connection offers another try", async ({ page }) => {
  await signUp(page);
  await page.goto("/assistente");
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body: `${JSON.stringify({ type: "delta", text: "Comecei e" })}\n`,
    }),
  );
  await ask(page, "Oi, tudo bem?");
  await expect(page.getByRole("log").getByRole("alert")).toContainText(
    "A conexão caiu",
  );
  await page.unroute("**/api/assistant");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText(/modo de teste/)).toBeVisible();
  await expect(page.getByText("Comecei e")).toHaveCount(0);
});

test("a refused message goes back to the box", async ({ page }) => {
  const user = await signUp(page);
  await sql(
    `insert into "AssistantUsage" ("userId", day, messages)
     select id, (now() at time zone 'America/Sao_Paulo')::date, 40 from "User" where handle = $1`,
    [user.handle],
  );
  await page.goto("/assistente");
  await ask(page, "Minha pergunta comprida");
  await expect(page.getByRole("log").getByRole("alert")).toContainText(
    "40 mensagens",
  );
  await expect(input(page)).toHaveValue("Minha pergunta comprida");
});

test("losing the network never shows the wrong consent or blocks the chat", async ({
  page,
}) => {
  const user = await signUp(page);
  await page.goto("/assistente");
  const consent = page.getByRole("checkbox", {
    name: /Usar os dados da minha conta/,
  });
  await consent.check();
  await expect(page.getByText(/agora usa os dados/)).toBeVisible();
  const cut = () =>
    page.route("**/*", (route) =>
      isAction(route.request()) ? route.abort() : route.fallback(),
    );
  await cut();
  await consent.click();
  await expect(page.getByText(/Confira sua conexão/)).toBeVisible();
  await expect(consent).toBeChecked();
  await expect(consent).toBeEnabled();
  await page.unrouteAll();
  await ask(page, "Oi, quem é você?");
  await expect(page.getByText(/modo de teste/)).toBeVisible();

  await page.getByRole("button", { name: "Nova conversa" }).click();
  await cut();
  await page
    .getByRole("navigation", { name: "Conversas" })
    .getByRole("button", { name: "Oi, quem é você?", exact: true })
    .click();
  await expect(page.getByText(/Não deu para abrir a conversa/)).toBeVisible();
  await page.unrouteAll();
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText(/modo de teste/)).toBeVisible();
  const [prefs] = await sql(
    `select "assistantShareData" from "User" where handle = $1`,
    [user.handle],
  );
  expect(prefs.assistantShareData).toBe(true);
});

test("pages do not ask for the consent until the panel opens", async ({
  page,
}) => {
  await signUp(page);
  let actions = 0;
  page.on("request", (r) => isAction(r) && actions++);
  await page.goto(`/book/${BOOK}`);
  const fab = page.getByRole("button", { name: /Abrir o Prático/ });
  await expect(fab).toBeVisible();
  await page.waitForLoadState("networkidle");
  const onLoad = actions;
  expect(onLoad).toBeLessThanOrEqual(1);
  await fab.click();
  await expect.poll(() => actions).toBe(onLoad + 1);
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(fab).toBeFocused();
  await fab.click();
  await page.waitForTimeout(500);
  expect(actions).toBe(onLoad + 1);
});

test("the panel holds the focus on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: /Abrir o Prático/ }).click();
  const panel = page.getByRole("dialog", { name: /Prático/ });
  await expect(panel).toHaveAttribute("aria-modal", "true");
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () =>
          document.activeElement === document.body ||
          Boolean(document.activeElement?.closest("#pratico-panel")),
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page.locator("main")).not.toHaveAttribute("inert");
});

test("visitors do not see the assistant", async ({ page }) => {
  await page.goto(`/book/${BOOK}`);
  await expect(
    page.getByRole("button", { name: /Abrir o Prático/ }),
  ).toHaveCount(0);
  const res = await page.request.post("/api/assistant", {
    data: { message: "oi" },
  });
  expect(res.status()).toBe(401);
});

test("the assistant follows the reader on every page after signing up", async ({
  page,
}) => {
  const user = uniqueUser("pratico");
  await page.goto("/");
  await page.goto("/auth?mode=register");
  await page.getByPlaceholder("Como te chamam").fill(user.name);
  await page.getByPlaceholder("seu_user").fill(user.handle);
  await page.getByPlaceholder("voce@email.com").fill(user.email);
  await page.getByPlaceholder("Crie uma senha forte").fill(user.password);
  await page.getByText("Li e aceito os").click();
  await page.getByRole("button", { name: /Criar minha conta/ }).click();
  await expect(page.getByText("Deixe o Trapiche com a sua cara")).toBeVisible();

  const fab = page.getByRole("button", { name: /Abrir o Prático/ });
  await expect(fab).toBeVisible();
  const home = page.getByRole("region", {
    name: "Pergunte qualquer coisa sobre os seus livros",
  });
  await expect(home).toBeVisible();

  await page.getByRole("button", { name: new RegExp(user.name) }).click();
  await expect(page.getByRole("menuitem", { name: /Prático/ })).toBeVisible();
  await page.getByRole("menuitem", { name: "Meu perfil" }).click();
  await expect(page).toHaveURL(new RegExp(`/u/${user.handle}`));
  await expect(fab).toBeVisible();

  await page.goto("/");
  await home
    .getByRole("button", { name: "Como está meu ano de leitura?" })
    .click();
  const panel = page.getByRole("dialog", { name: /Prático/ });
  await expect(
    panel.getByText("Como está meu ano de leitura? Quero os números"),
  ).toBeVisible();
  await expect(panel.getByText(/modo de teste/)).toBeVisible();
});

test("the theme can be changed from the header", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Tema:/ }).click();
  await page.getByRole("menuitemradio", { name: "Escuro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Tema: escuro" }),
  ).toBeVisible();
});
