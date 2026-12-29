import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { signUp, uniqueUser } from "./helpers";

async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 25; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${target}`);
}

async function type(page: Page, label: string, text: string) {
  await tabTo(page, page.getByLabel(label, { exact: true }));
  await page.keyboard.type(text);
}

test("a reader signs up using only the keyboard", async ({ page }) => {
  const user = uniqueUser("kbd");
  await page.goto("/auth", { waitUntil: "networkidle" });
  await tabTo(page, page.getByRole("button", { name: "Criar conta" }));
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Crie sua conta." }),
  ).toBeFocused();

  await type(page, "Nome", user.name);
  await type(page, "Usuário", `@${user.handle.toUpperCase()}`);
  await type(page, "E-mail", user.email);
  await type(page, "Senha", user.password);
  await page.keyboard.press("Enter");

  const terms = page.getByRole("checkbox", { name: /Li e aceito os Termos/ });
  await expect(terms).toBeFocused();
  await expect(terms).toHaveAccessibleDescription(/Aceite os Termos/);
  const box = terms.locator("xpath=following-sibling::span[1]");
  await expect(box).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  await expect(terms).toBeChecked();

  await tabTo(page, page.getByRole("button", { name: "Criar minha conta" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/");
  await expect(page.locator("header").getByText(`@${user.handle}`)).toHaveCount(
    1,
  );
});

test("a reader signs in with the keyboard and lands on the page they came from", async ({
  page,
}) => {
  const user = await signUp(page);
  await page.context().clearCookies();
  await page.goto("/auth?next=%2Fsuporte", { waitUntil: "networkidle" });
  await type(page, "E-mail", user.email);
  await type(page, "Senha", user.password);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Mostrar senha" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Senha", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  const remember = page.getByRole("checkbox", { name: /Manter conectado/ });
  await tabTo(page, remember);
  await page.keyboard.press("Space");
  await expect(remember).not.toBeChecked();

  await page.evaluate(() =>
    window.addEventListener("pagehide", () =>
      sessionStorage.setItem(
        "busy-until-left",
        String(
          document.querySelector<HTMLButtonElement>("button[type=submit]")
            ?.disabled,
        ),
      ),
    ),
  );
  await tabTo(page, page.getByRole("button", { name: "Entrar", exact: true }));
  await page.keyboard.press("Enter");
  await page.waitForURL("**/suporte");
  expect(
    await page.evaluate(() => sessionStorage.getItem("busy-until-left")),
  ).toBe("true");
});

test("a wrong password is announced and the form stays usable", async ({
  page,
}) => {
  const user = await signUp(page);
  await page.context().clearCookies();
  await page.goto("/auth", { waitUntil: "networkidle" });
  await type(page, "E-mail", user.email);
  await type(page, "Senha", "Senha-errada-1");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Entrar", exact: true }),
  ).toBeEnabled();
});

test("losing the connection shows a message instead of a stuck button", async ({
  page,
}) => {
  await page.goto("/auth", { waitUntil: "networkidle" });
  await page.route("**/api/auth/sign-in/email", (route) => route.abort());
  await type(page, "E-mail", "alguem@teste.local");
  await type(page, "Senha", "Senha-errada-1");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("alert").filter({ hasText: "Confira sua conexão" }),
  ).toBeVisible();
});

test("sign up explains the username rule next to the field", async ({
  page,
}) => {
  await page.goto("/auth?mode=register", { waitUntil: "networkidle" });
  let requests = 0;
  page.on("request", (r) => {
    if (r.url().includes("/sign-up/")) requests++;
  });
  await page.getByRole("checkbox", { name: /Li e aceito os Termos/ }).focus();
  await page.keyboard.press("Space");
  await type(page, "Nome", "Leitora");
  await type(page, "Usuário", "ana maria!");
  await page.keyboard.press("Enter");
  const handle = page.getByLabel("Usuário", { exact: true });
  await expect(handle).toBeFocused();
  await expect(handle).toHaveAttribute("aria-invalid", "true");
  await expect(handle).toHaveAccessibleDescription(
    "O usuário precisa ter de 3 a 30 caracteres: letras, números, ponto ou _.",
  );
  await page.keyboard.type("x");
  await expect(handle).not.toHaveAttribute("aria-invalid", "true");
  expect(requests).toBe(0);
});

test("password recovery works from the keyboard and back", async ({ page }) => {
  await page.goto("/auth", { waitUntil: "networkidle" });
  await tabTo(page, page.getByRole("button", { name: "Esqueci minha senha" }));
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Esqueceu a senha?" }),
  ).toBeFocused();
  await type(page, "E-mail da conta", "ninguem@teste.local");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Verifique seu e-mail." }),
  ).toBeFocused();
  await tabTo(page, page.getByRole("button", { name: "Reenviar link" }));
  await page.keyboard.press("Enter");
  await tabTo(
    page,
    page.getByRole("main").getByRole("button", { name: "Voltar", exact: true }),
  );
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Atraque no porto." }),
  ).toBeFocused();
});

for (const scheme of ["light", "dark"] as const)
  test(`every auth form passes axe with errors showing in ${scheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const [query, submit] of [
      ["", "Entrar"],
      ["?mode=register", "Criar minha conta"],
      ["?mode=forgot", "Enviar link de recuperação"],
      ["?token=abc", "Redefinir senha"],
    ]) {
      await page.goto(`/auth${query}`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: submit, exact: true }).click();
      await expect(page.locator("[aria-invalid=true]").first()).toBeFocused();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target)}`),
        query,
      ).toEqual([]);
    }
  });
