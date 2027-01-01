import { Client } from "pg";
import { afterEach, expect, it, vi } from "vitest";
import { strictSsl } from "@/lib/db-url";

const BASE = "postgresql://user:secret@db.example.com/app";

afterEach(() => vi.restoreAllMocks());

it.each(["prefer", "require", "verify-ca"])(
  "asks for verify-full instead of %s, without a warning",
  (mode) => {
    const warn = vi.spyOn(process, "emitWarning").mockReturnValue();
    const url = strictSsl(`${BASE}?sslmode=${mode}&channel_binding=require`)!;
    expect(url).toBe(`${BASE}?sslmode=verify-full&channel_binding=require`);
    expect(new Client({ connectionString: url }).ssl).toEqual({});
    expect(warn).not.toHaveBeenCalled();
  },
);

it.each([
  undefined,
  BASE,
  `${BASE}?sslmode=disable`,
  `${BASE}?sslmode=no-verify`,
  `${BASE}?sslmode=verify-full`,
  `${BASE}?uselibpqcompat=true&sslmode=require`,
])("leaves %s alone", (url) => {
  expect(strictSsl(url)).toBe(url);
});
