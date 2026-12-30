import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

type Args = { where?: unknown; select?: Record<string, unknown> };

const queries: { model: string; args: Args }[] = [];

vi.mock("@/lib/session", () => ({ getViewerId: async () => "reader-1" }));
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    {
      get: (_, model: string) =>
        new Proxy(
          {},
          {
            get: (_, method: string) => async (args: Args) => {
              queries.push({
                model: model[0].toUpperCase() + model.slice(1),
                args,
              });
              if (method === "findMany") return [];
              return model === "user" ? { handle: "leitora" } : null;
            },
          },
        ),
    },
  ),
}));

const ABOUT_OTHERS: Record<string, string> = {
  "Notification.actor":
    "likes, comments and follows already cover what they did",
  "Report.profile":
    "who reported a reader is confidential and belongs to the reporter",
  "UserBlock.blocked": "a blocked reader is never told about it",
  "SupportMessage.author": "staff replies belong to another reader's ticket",
};

const NOT_EXPORTED: Record<string, string> = {
  "Session.token": "secret",
  "Account.password": "secret",
  "Account.accessToken": "secret",
  "Account.refreshToken": "secret",
  "Account.idToken": "secret",
  "Account.accessTokenExpiresAt": "describes a secret",
  "Account.refreshTokenExpiresAt": "describes a secret",
  "ApiKey.hash": "secret",
  "SupportTicket.staffReadAt": "when the staff opened the ticket",
  "ImportRow.index": "the rows are already in order",
  "ImportRow.createdAt": "same moment as the import",
  "Book.googleRating": "never filled for a book added by a reader",
  "Book.googleRatingsCount": "never filled for a book added by a reader",
  "Book.curatedAt": "moderation of the catalogue",
  "Book.curatedById": "moderation of the catalogue",
  "Book.hiddenAt": "moderation of the catalogue",
  "Book.syncedAt": "catalogue refresh",
  "HomePick.createdAt": "what the team chose for the home page",
};

interface Field {
  name: string;
  type: string;
  attributes: string;
}

function parseModels(schema: string) {
  return new Map(
    [...schema.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}/gm)].map(
      ([, name, body]) => [
        name,
        body
          .split("\n")
          .map((line) => /^\s+(\w+)\s+(\w+)(?:\[\]|\?)?(.*)$/.exec(line))
          .filter((m) => m !== null)
          .map(([, name, type, attributes]): Field => ({
            name,
            type,
            attributes,
          })),
      ],
    ),
  );
}

type Models = ReturnType<typeof parseModels>;

const foreignKeys = (fields: Field[]) =>
  fields.flatMap(
    (f) => /fields: \[([^\]]+)\]/.exec(f.attributes)?.[1].split(/,\s*/) ?? [],
  );

function personalModels(models: Models) {
  const linked = new Set(["User"]);
  for (let before = 0; before !== linked.size;) {
    before = linked.size;
    for (const [name, fields] of models)
      if (
        fields.some(
          (f) =>
            f.attributes.includes("@relation(") &&
            f.attributes.includes("fields:") &&
            (f.type === "User" ||
              (linked.has(f.type) && f.attributes.includes("Cascade"))),
        )
      )
        linked.add(name);
  }
  return [...linked];
}

function exportedFields(models: Models) {
  const found = new Set<string>();
  const walk = (model: string, select: Record<string, unknown> = {}) => {
    for (const [name, value] of Object.entries(select)) {
      if (!value) continue;
      found.add(`${model}.${name}`);
      const type = models.get(model)?.find((f) => f.name === name)?.type;
      const nested = (value as Args).select;
      if (type && nested) walk(type, nested);
    }
  };
  for (const q of queries) walk(q.model, q.args.select);
  return found;
}

function missingFrom(schema: string) {
  const models = parseModels(schema);
  const exported = exportedFields(models);
  const fields = personalModels(models).flatMap((model) => {
    const all = models.get(model)!;
    const keys = foreignKeys(all);
    return all
      .filter(
        (f) =>
          !models.has(f.type) &&
          !keys.includes(f.name) &&
          !/@id\b/.test(f.attributes),
      )
      .map((f) => `${model}.${f.name}`)
      .filter((path) => !exported.has(path));
  });
  const relations = [...models].flatMap(([model, all]) =>
    all
      .filter((f) => f.type === "User" && f.attributes.includes("fields:"))
      .filter((f) => {
        const [key] = foreignKeys([f]);
        return !queries.some(
          (q) =>
            q.model === model &&
            (q.args.where as Record<string, unknown>)?.[key] === "reader-1",
        );
      })
      .map((f) => `${model}.${f.name}`),
  );
  return [...fields, ...relations].filter(
    (path) => !(path in NOT_EXPORTED) && !(path in ABOUT_OTHERS),
  );
}

const schema = readFileSync("prisma/schema.prisma", "utf8");

beforeAll(async () => {
  const { GET } = await import("@/app/api/me/export/route");
  expect((await GET()).status).toBe(200);
});

describe("personal data export", () => {
  it("covers every field of every model linked to a reader", () => {
    expect(personalModels(parseModels(schema))).toEqual(
      expect.arrayContaining(["ImportRow", "AssistantMessage", "UserBookTag"]),
    );
    expect(missingFrom(schema)).toEqual([]);
  });

  it("never exports a secret or a field listed as left out", () => {
    const exported = exportedFields(parseModels(schema));
    expect(Object.keys(NOT_EXPORTED).filter((f) => exported.has(f))).toEqual(
      [],
    );
  });

  it("notices a new model and a new field", () => {
    const changed =
      schema.replace("model Loan {", "model Loan {\n  place String?") +
      `
model Shelfie {
  id     String @id
  userId String
  photo  String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}
`;
    expect(missingFrom(changed)).toEqual([
      "Loan.place",
      "Shelfie.photo",
      "Shelfie.user",
    ]);
  });
});
