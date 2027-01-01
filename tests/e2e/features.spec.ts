import { expect, test } from "@playwright/test";
import pg from "pg";
import { BOOK, signUp } from "./helpers";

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

test("email preferences save and persist", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/u/${user.handle}?editar=emails`);
  await page.getByText("Resumo do mês").click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Preferências de e-mail salvas.")).toBeVisible();
  const [row] = await sql(
    `select "monthlyDigest", "inactivityReminder" from "User" where handle = $1`,
    [user.handle],
  );
  expect(row).toEqual({ monthlyDigest: true, inactivityReminder: false });
});

test("renaming the profile updates the header right away", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/u/${user.handle}`);
  const header = page.locator("header");
  await expect(header.getByText(user.name)).toBeAttached();

  const handle = `${user.handle.slice(0, 24)}_novo`;
  await page.getByRole("button", { name: "Editar perfil" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Nome Novo");
  await page.getByLabel("Usuário").fill(handle);
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.waitForURL(`**/u/${handle}`);
  await expect(header.getByText("Nome Novo")).toBeAttached();
  await expect(header.getByText(`@${handle}`)).toBeAttached();

  await page.reload();
  await expect(header.getByText("Nome Novo")).toBeAttached();
  await page.goto("/profile");
  await expect(page).toHaveURL(new RegExp(`/u/${handle}$`));
});

test("the profile photo opens in full screen", async ({ page, browser }) => {
  const user = await signUp(page);
  await page.goto(`/u/${user.handle}`);
  const open = { name: `Ver foto de ${user.name} em tela cheia` };
  await expect(
    page.getByRole("button", { name: "Alterar foto" }),
  ).toBeVisible();
  await expect(page.getByRole("button", open)).toHaveCount(0);

  await page.locator("input[type=file]").setInputFiles("public/google.png");
  await expect(page.getByText("Foto atualizada.")).toBeVisible();

  const visitor = await browser.newContext();
  const anon = await visitor.newPage();
  await anon.goto(`/u/${user.handle}`);
  for (const viewer of [page, anon]) {
    await viewer.getByRole("button", open).click();
    const dialog = viewer.getByRole("dialog", { name: `Foto de ${user.name}` });
    await expect(dialog.getByRole("img", { name: user.name })).toBeVisible();
    await viewer.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(viewer.getByRole("button", open)).toBeFocused();
  }
  await visitor.close();
});

test("feature a trophy on the profile", async ({ page, browser }) => {
  const user = await signUp(page);
  await sql(
    `with b as (
       insert into "Book" (id, title, authors) values ('t-' || $1::text, 'Livro do troféu', '{Autora}')
       returning id
     ), u as (select id from "User" where handle = $1),
     c as (
       insert into "Challenge" (id, "userId", title, kind, target, "startsAt", "endsAt")
       select 'c-' || $1, id, 'Primeiro passo', 'ANY', 1, now() - interval '30 days', now() + interval '30 days' from u
     )
     insert into "Reading" (id, "userId", "bookId", number, status, "endedAt")
     select 'r-' || $1, u.id, b.id, 1, 'FINISHED', now() - interval '3 days' from u, b`,
    [user.handle],
  );
  await page.goto(`/u/${user.handle}`);
  await page.getByRole("button", { name: "Destacar um troféu" }).click();
  await page.getByRole("radio", { name: "Primeiro passo, bronze" }).check();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Perfil atualizado.")).toBeVisible();

  const visitor = await browser.newContext();
  const anon = await visitor.newPage();
  await anon.goto(`/u/${user.handle}`);
  await anon.getByRole("button", { name: /Troféu em destaque/ }).click();
  await expect(anon.getByRole("dialog")).toContainText("Primeiro passo");
  await visitor.close();
});

test("manage tags from the shelf", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Quero ler", exact: true }).click();
  await expect(page.getByText("Suas tags")).toBeVisible();
  await page.goto(`/u/${user.handle}?tab=estante`);
  await page.getByRole("button", { name: "Criar tags" }).click();
  const dialog = page.getByRole("dialog", { name: "Suas tags" });
  await dialog.getByPlaceholder(/Nova tag/).fill("emprestados");
  await dialog.getByRole("button", { name: "Criar" }).click();
  await expect(page.getByText("Tag criada.")).toBeVisible();
  await expect(dialog.getByLabel("Nome da tag")).toHaveValue("emprestados");
  await dialog.getByLabel("Nome da tag").fill("emprestado pra Ana");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Tag salva.")).toBeVisible();
  await dialog.getByRole("button", { name: /Apagar a tag/ }).click();
  await page.getByRole("button", { name: "Apagar tag", exact: true }).click();
  await expect(page.getByText("Tag apagada.")).toBeVisible();
});

test("edit and delete a quote", async ({ page }) => {
  await signUp(page);
  await page.goto(`/book/${BOOK}`);
  const text = `Trecho ${Date.now()}`;
  await page
    .getByRole("button", { name: /Guardar citação|Nenhuma citação/ })
    .first()
    .click();
  await page.getByPlaceholder("“Viver é muito perigoso.”").fill(text);
  await page.getByRole("button", { name: "Guardar citação" }).last().click();
  const card = page.locator("figure", { hasText: text });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Criar imagem" }).click();
  await expect(
    page.getByRole("img", { name: /^Imagem para compartilhar: citação/ }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar imagem" }).click();
  expect((await download).suggestedFilename()).toMatch(/^trapiche-citacao-/);
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "Editar" }).click();
  await page.getByText("Só para mim").last().click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(card.getByText("Só para mim")).toBeVisible();
  await card.getByRole("button", { name: "Apagar" }).click();
  await page.getByRole("button", { name: "Apagar citação" }).click();
  await expect(page.getByText("Citação apagada.")).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("change the edition of a book being read", async ({ page }) => {
  await signUp(page);
  await page.goto(`/book/${BOOK}`);
  const change = page.getByRole("button", { name: "Trocar edição" });
  await expect(change).toHaveCount(0);
  const other = `e2e-edition-${Date.now()}`;
  const publisher = `Editora ${other}`;
  await sql(
    `insert into "Book" (id, title, authors, categories, "workId", publisher, "pageCount", "curatedAt")
     select $1, title, authors, categories, "workId", $2, 400, now() from "Book" where id = $3`,
    [other, publisher, BOOK],
  );
  try {
    await page
      .getByRole("button", { name: "Outros status de leitura" })
      .click();
    await page.getByRole("menuitem", { name: "Lendo", exact: true }).click();
    await page.getByRole("button", { name: "Comecei" }).click();
    await page.getByRole("button", { name: "Editar progresso" }).click();
    await page.getByRole("dialog").getByRole("spinbutton").first().fill("40");
    await page.getByRole("button", { name: "Salvar" }).click();
    await change.click();
    await page.getByRole("button", { name: publisher }).click();
    await page.getByLabel("Em que página você está nesta edição?").fill("52");
    await page.getByRole("button", { name: "Usar esta edição" }).click();
    await expect(page).toHaveURL(new RegExp(other));
    await expect(page.getByText("página 52 de 400")).toBeVisible();
    await page.goto(`/book/${BOOK}`);
    await expect(page.getByText("Você tem outra edição")).toBeVisible();
  } finally {
    for (const table of ["ReadingSession", "Activity", "Reading", "UserBook"])
      await sql(`delete from "${table}" where "bookId" = $1`, [other]);
    await sql(`delete from "Book" where id = $1`, [other]);
  }
});

test("admins place a book in a series", async ({ page }) => {
  const user = await signUp(page);
  await sql(`update "User" set "isAdmin" = true where handle = $1`, [
    user.handle,
  ]);
  const name = `Série E2E ${Date.now()}`;
  await page.goto(`/book/${BOOK}`);
  const existing = page.getByRole("button", { name: "Editar", exact: true });
  if (
    await existing
      .first()
      .isVisible()
      .catch(() => false)
  )
    await existing.first().click();
  else
    await page.getByRole("button", { name: "+ Adicionar a uma série" }).click();
  await page.getByPlaceholder("Ex.: Trilogia da Fundação").fill(name);
  await page.getByPlaceholder("1", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Série salva.")).toBeVisible();
  await expect(page.getByRole("link", { name })).toBeVisible();
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
});

test("create a developer key with write access", async ({ page }) => {
  await signUp(page);
  await page.goto("/desenvolvedores");
  await page.getByText("Li e concordo com essas regras.").click();
  await page.getByRole("button", { name: "Ativar acesso" }).click();
  await page
    .getByRole("button", { name: /Nova chave|Criar chave/ })
    .first()
    .click();
  await page.getByRole("dialog").getByRole("textbox").fill("app mobile");
  await page.getByRole("dialog").getByText("Permitir escrita").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Criar chave" })
    .click();
  await expect(page.getByText(/trp_live_/).first()).toBeVisible();
  await page.getByRole("button", { name: "Pronto" }).click();
  await expect(page.getByText("leitura e escrita")).toBeVisible();
});

test("a pasted list ends up on the shelf, and the trophy turns into an image", async ({
  page,
}) => {
  const user = await signUp(page);
  await page.goto("/importar");
  await page.getByRole("button", { name: "Colar lista" }).click();
  await page
    .getByLabel(/Um livro por linha/)
    .fill("1. Torto Arado - Itamar Vieira Junior ★★★★★");
  await page.getByRole("button", { name: /^Importar 1 livro/ }).click();
  await expect(page.getByText("Importação concluída")).toBeVisible({
    timeout: 60_000,
  });
  await page.goto(`/u/${user.handle}?tab=estante`);
  await expect(page.getByText("Torto Arado").first()).toBeVisible();

  await page.goto("/desafios");
  await page
    .getByRole("button", { name: "Criar imagem do troféu Desde o início" })
    .click();
  await expect(
    page.getByRole("img", { name: /^Imagem para compartilhar: troféu/ }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByRole("button", { name: "Baixar imagem" }),
  ).toBeEnabled();
});

test("run an import to the end", async ({ page }) => {
  test.setTimeout(150_000);
  const user = await signUp(page);
  await page.goto("/importar");
  const csv = [
    "Title,Author,ISBN13,My Rating,Date Read,Bookshelves,Exclusive Shelf",
    'Grande sertão,Eduardo de Faria Coutinho,"=""9788580331431""",5,2024/03/10,"clássicos, read",read',
    "Um livro que não existe xyz,Ninguém Nenhum,,0,,to-read,to-read",
  ].join("\n");
  await page.locator('input[type="file"]').setInputFiles({
    name: "goodreads.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByRole("button", { name: "Importar 2 livros" }).click();
  await expect(page.getByText("Importação concluída")).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText("Um livro que não existe xyz")).toBeVisible();
  await page.getByRole("link", { name: "Ver minha estante" }).click();
  await expect(page).toHaveURL(new RegExp(`/u/${user.handle}`));
  await expect(page.getByRole("button", { name: /clássicos/ })).toBeVisible();
});

test("track an e-book by percentage", async ({ page }) => {
  await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Outros status de leitura" }).click();
  await page.getByRole("menuitem", { name: "Lendo", exact: true }).click();
  await page.getByRole("button", { name: "Comecei" }).click();
  await expect(
    page.getByRole("heading", { name: "Sua leitura" }),
  ).toBeVisible();
  await page.getByRole("radio", { name: "E-book" }).click();
  await expect(page.getByText("Formato: e-book.")).toBeVisible();
  await page.getByRole("button", { name: "Editar progresso" }).click();
  await page.getByLabel("Lido (%)").fill("37");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("37% do e-book")).toBeVisible();
});

test("fix the page count and log in percent", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Outros status de leitura" }).click();
  await page.getByRole("menuitem", { name: "Lendo", exact: true }).click();
  await page.getByRole("button", { name: "Comecei" }).click();

  const total = page.getByRole("button", { name: /corrigir o total/ });
  const recorded = Number((await total.innerText()).match(/\d+/)![0]);
  const mine = recorded + 1000;
  await total.click();
  await page.getByLabel("Total de páginas").fill(String(mine));
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(
    page.getByText("Total de páginas corrigido para você."),
  ).toBeVisible();
  await expect(total).toContainText(`${mine} páginas`);

  await page.getByRole("button", { name: "Registrar leitura" }).click();
  const dialog = page.getByRole("dialog", { name: "Registrar leitura" });
  await expect(dialog.getByLabel("Parei na página")).toBeVisible();
  await dialog.getByRole("button", { name: "Informar em %" }).click();
  await dialog.getByLabel("Parei em (%)").fill("50");
  const half = Math.round(mine / 2);
  await expect(
    dialog.getByText(`pág. ${half} de ${mine}, +${half} pgs`),
  ).toBeVisible();
  await dialog.getByLabel("Minutos").fill("40");
  await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
  await expect(page.getByText("Leitura registrada no diário.")).toBeVisible();
  await expect(page.getByText(`página ${half} de ${mine}`)).toBeVisible();

  const [row] = await sql(
    `select b."pageCount" as recorded, ub."pageCount" as own, ub."currentPage" as page
     from "UserBook" ub join "Book" b on b.id = ub."bookId"
     join "User" u on u.id = ub."userId" where u.handle = $1`,
    [user.handle],
  );
  expect(row).toEqual({ recorded, own: mine, page: half });

  await page.getByRole("button", { name: "Registrar leitura" }).click();
  await expect(dialog.getByLabel("Parei em (%)")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar" }).click();

  await page.getByRole("button", { name: "Editar progresso" }).click();
  const progress = page.getByRole("dialog", { name: "Editar progresso" });
  await expect(progress.getByLabel("Lido (%)")).toHaveValue(/^(50|50\.1)$/);
  await progress.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText(`página ${half} de ${mine}`)).toBeVisible();
});

test("search the shelf and export it as csv", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Quero ler", exact: true }).click();
  await expect(page.getByText("Suas tags")).toBeVisible();
  await page.goto(`/u/${user.handle}?tab=estante`);
  await page.getByPlaceholder(/Buscar entre/).fill("zzz-nada");
  await expect(page.getByText("Nada na estante com “zzz-nada”.")).toBeVisible();
  const csv = await page.request.get("/api/me/export.csv");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain("to-read");
});

test("lend a book and get it back", async ({ page }) => {
  await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Quero ler", exact: true }).click();
  await page.getByRole("button", { name: /^Emprestei/ }).click();
  await page.getByPlaceholder("Ana, minha irmã").fill("Bia");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Anotado: está com Bia.")).toBeVisible();
  await expect(page.locator("#emprestimo")).toContainText("Com Bia desde");
  await page.goto("/");
  await expect(page.getByText("Fora da sua estante")).toBeVisible();
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Devolvido" }).click();
  await expect(
    page.getByText("Que bom, o livro voltou pra casa."),
  ).toBeVisible();
});

test("start a ready-made challenge from the home page", async ({ page }) => {
  await signUp(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Encarar os calhamaços/ }).click();
  await page.getByText("Puxado").click();
  await page.getByRole("button", { name: "Começar desafio" }).click();
  await expect(page.getByText("Desafio criado. Boa sorte!")).toBeVisible();
  const badges = page.getByRole("region", { name: "Desafios" });
  await expect(
    badges.getByRole("link", { name: /Encarar os calhamaços/ }),
  ).toContainText("0 de 6 livros");
});

test("create a custom challenge and delete it", async ({ page }) => {
  await signUp(page);
  await page.goto("/desafios");
  await page
    .getByRole("button", { name: "Criar desafio personalizado" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("De um autor").click();
  await dialog.getByPlaceholder("Clarice Lispector").fill("Lygia Bojunga");
  await dialog.getByRole("button", { name: "Um livro a menos" }).click();
  await dialog.getByRole("button", { name: "Criar desafio" }).click();
  await expect(page.getByText("Desafio criado. Boa sorte!")).toBeVisible();
  const title = "4 livros de Lygia Bojunga";
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.getByRole("button", { name: `Apagar o desafio ${title}` }).click();
  await page.getByRole("button", { name: "Apagar", exact: true }).click();
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
});

test("draw the next book from the pile and start it", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Quero ler", exact: true }).click();
  await expect(page.getByText("Suas tags")).toBeVisible();
  await page.goto(`/u/${user.handle}?tab=estante&status=WANT&sortear=1`);
  await page.getByRole("button", { name: "Sortear", exact: true }).click();
  await page.getByRole("button", { name: "Começar a ler" }).click();
  await expect(page).toHaveURL(new RegExp(`/book/${BOOK}`));
  await expect(
    page.getByRole("heading", { name: "Sua leitura" }),
  ).toBeVisible();
});

test("book page links to stores", async ({ page }) => {
  await page.goto(`/book/${BOOK}`);
  const amazon = page.getByRole("link", { name: /Amazon/ });
  await expect(amazon).toHaveAttribute("href", /amazon\.com\.br\/s\?k=/);
  await expect(amazon).toHaveAttribute("target", "_blank");
  await expect(
    page.getByRole("link", { name: /Estante Virtual/ }),
  ).toBeVisible();
});

test("register a book that is not in the catalog", async ({ page }) => {
  await signUp(page);
  const title = `Livro de teste ${Date.now().toString(36)}`;
  await page.goto(`/search?q=${encodeURIComponent(title)}`);
  await page.getByRole("link", { name: "Cadastrar livro" }).click();
  await expect(page.getByLabel("Título", { exact: true })).toHaveValue(title);
  await page.getByLabel("Autores").fill("Autora Inventada");
  await expect(page.getByLabel("Idioma")).toHaveValue("pt");
  await page.getByLabel("Páginas").fill("123");
  await page.getByRole("button", { name: "Cadastrar livro" }).click();
  await page.waitForURL(/\/book\/TR[0-9A-Z]{14}$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Cadastrado por um leitor")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  await expect(page.getByText("Powered by Google")).toHaveCount(0);

  await page.getByRole("button", { name: "Editar dados" }).click();
  await page
    .getByLabel("Editora")
    .filter({ visible: true })
    .fill("Editora do Teste");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Dados do livro atualizados.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Editora do Teste" }).first(),
  ).toBeVisible();

  const [row] = await sql(
    `select "coverUrl", description, "pageCount" from "Book" where title = $1`,
    [title],
  );
  expect(row).toEqual({ coverUrl: null, description: null, pageCount: 123 });

  await page.goto(`/search?q=${encodeURIComponent(title)}`);
  await expect(
    page.getByRole("heading", { name: "Cadastrados por leitores" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});

test("visitors are sent to login before registering a book", async ({
  page,
}) => {
  await page.goto("/livro/novo?titulo=Teste");
  await expect(page).toHaveURL(/\/auth\?next=/);
});

test("the phone bar logs a session and opens the assistant", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Quero ler", exact: true }).click();
  await expect(page.getByText("Suas tags")).toBeVisible();
  await sql(
    `with s as (
       update "UserBook" set status = 'READING'
       where "userId" = (select id from "User" where handle = $1)
       returning "userId", "bookId"
     )
     insert into "Reading" (id, "userId", "bookId", number, status, "startedAt")
     select 'r-' || $1, "userId", "bookId", 1, 'ACTIVE', (now() at time zone 'America/Sao_Paulo')::date from s`,
    [user.handle],
  );

  await page.goto("/");
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  const bar = page.getByRole("navigation", { name: "Navegação rápida" });
  await bar.getByRole("button", { name: "Registrar" }).click();
  const dialog = page.getByRole("dialog", { name: "Registrar leitura" });
  await dialog.getByLabel("Parei na página").fill("12");
  await dialog.getByLabel("Minutos").fill("20");
  await dialog.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByText("Leitura registrada no diário.")).toBeVisible();

  await bar.getByRole("link", { name: "Estante" }).click();
  await expect(page).toHaveURL(new RegExp(`/u/${user.handle}\\?tab=estante`));
  await expect(bar.getByRole("link", { name: "Estante" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const pilot = bar.getByRole("button", { name: /Abrir o Prático/ });
  await pilot.click();
  await expect(page.getByRole("dialog", { name: /Prático/ })).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(pilot).toBeFocused();
});

test("favorites are picked from the shelf on the profile", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Quero ler", exact: true }).click();
  await expect(page.getByText("Suas tags")).toBeVisible();
  await page.goto(`/u/${user.handle}`);
  await page.getByRole("button", { name: "Escolher favoritos" }).click();
  const dialog = page.getByRole("dialog", { name: "Seus 5 favoritos" });
  await dialog
    .getByRole("button", { name: /^Adicionar .* favoritos$/ })
    .click();
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Favoritos atualizados.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Editar", exact: true }),
  ).toBeVisible();
});

test("finishing a book offers an image to share", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Quero ler", exact: true }).click();
  await expect(page.getByText("Suas tags")).toBeVisible();
  await sql(
    `with s as (
       update "UserBook" set status = 'READING'
       where "userId" = (select id from "User" where handle = $1)
       returning "userId", "bookId"
     )
     insert into "Reading" (id, "userId", "bookId", number, status, "startedAt")
     select 'f-' || $1, "userId", "bookId", 1, 'ACTIVE', (now() at time zone 'America/Sao_Paulo')::date from s`,
    [user.handle],
  );
  await page.reload();
  await page.getByRole("button", { name: "Marcar como concluído" }).click();
  await page.getByRole("button", { name: "Marcar como lido" }).click();

  const dialog = page.getByRole("dialog", { name: "Conte que você terminou" });
  await expect(
    dialog.getByAltText(/^Imagem para compartilhar: terminei de ler/),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Baixar imagem" }).click();
  expect((await download).suggestedFilename()).toBe(
    `trapiche-${user.handle}-${BOOK}.png`,
  );
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Lido", exact: true }).click();
  await page.getByRole("menuitem", { name: "Imagem para stories" }).click();
  await expect(dialog).toBeVisible();
});

test("admins see the searches that found nothing", async ({ page }) => {
  const user = await signUp(page);
  const letters = user.handle.replace(/\d/g, (d) => "abcdefghij"[Number(d)]);
  const term = `xqzw livro ${letters}`;
  await sql(`insert into "SearchMiss" ("term", "label") values ($1, $1)`, [
    term,
  ]);
  await sql(`update "User" set "isAdmin" = true where handle = $1`, [
    user.handle,
  ]);
  await page.goto("/admin/buscas");
  const row = page.getByRole("listitem").filter({ hasText: term });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: /^Tirar/ }).click();
  await expect(page.getByText("Busca tirada da lista.")).toBeVisible();
  await expect(row).toBeHidden();
});

test("admins draft a ticket reply with AI and review it before sending", async ({
  page,
  browser,
}) => {
  const reader = await browser.newContext();
  const readerPage = await reader.newPage();
  await signUp(readerPage);
  await readerPage.goto("/suporte/novo");
  await readerPage.getByLabel("Assunto").fill("A capa está errada");
  await readerPage.getByLabel("Mensagem").fill("É de outra edição.");
  await readerPage.getByRole("button", { name: "Abrir ticket" }).click();
  await readerPage.waitForURL(/\/suporte\/(?!novo)/);
  const ticketId = readerPage.url().split("/").at(-1);

  const user = await signUp(page);
  await sql(`update "User" set "isAdmin" = true where handle = $1`, [
    user.handle,
  ]);
  await page.goto(`/admin/suporte/${ticketId}`);
  const message = page.getByRole("textbox", { name: "Mensagem" });
  await page.getByRole("button", { name: "Escrever com IA" }).click();
  await page.getByRole("button", { name: "Acatado", exact: true }).click();
  await page
    .getByLabel("O que a resposta precisa dizer?")
    .fill("A capa já foi trocada");
  await page.getByRole("button", { name: "Escrever resposta" }).click();
  const draft =
    "Oi, Leitora!\n\nSeu pedido foi aceito e a capa já foi trocada.";
  await expect(message).toHaveValue(draft);

  await page.getByRole("button", { name: "Encurtar" }).click();
  await expect(message).toHaveValue("Oi, Leitora!\n\nTexto ajustado.");
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(message).toHaveValue(draft);

  await message.fill("Volta em [completar: prazo].");
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByText(/Preencha o trecho/)).toBeVisible();
  await message.fill("Capa trocada!");
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByText("Aguardando usuário")).toBeVisible();
  await expect(readerPage.getByText("Capa trocada!")).toBeVisible({
    timeout: 40_000,
  });
  await reader.close();
});

test("the yearly recap plays as scenes", async ({ page }) => {
  const user = await signUp(page);
  await page.goto(`/book/${BOOK}`);
  await page.getByRole("button", { name: "Outros status de leitura" }).click();
  await page.getByRole("menuitem", { name: "Lido", exact: true }).click();
  await page.getByLabel("Terminou em", { exact: true }).fill(
    new Date().toLocaleDateString("pt-BR", {
      timeZone: "America/Sao_Paulo",
    }),
  );
  await page.getByRole("button", { name: "Marcar como lido" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.goto(`/u/${user.handle}/retrospectiva`);
  await page.getByRole("button", { name: "Assistir" }).click();
  const player = page.getByRole("dialog", { name: "Retrospectiva em cenas" });
  await player.getByRole("button", { name: "Pausar" }).click();
  await expect(
    player.getByRole("heading", { name: /em livros/ }),
  ).toBeVisible();
  const next = player.getByRole("button", { name: "Próxima cena" });
  while (await next.count()) await next.click();
  await expect(
    player.getByRole("heading", { name: "Terra à vista" }),
  ).toBeVisible();
  await expect(
    player.getByRole("button", { name: "Imagem para stories" }),
  ).toBeVisible();
  await player.getByRole("button", { name: "Fechar" }).click();
  await expect(player).toBeHidden();
});
