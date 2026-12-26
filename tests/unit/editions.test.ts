import { describe, expect, it } from "vitest";
import {
  cleanAuthor,
  editionScore,
  groupWorks,
  legacyWorkKeys,
  sameTitle,
  workKey,
} from "@/lib/editions";
import { publisherCore, toIsbn13 } from "@/lib/open-library";
import type { GoogleBooksVolume } from "@/lib/types/book";

const vol = (
  id: string,
  info: Partial<GoogleBooksVolume["volumeInfo"]>,
): GoogleBooksVolume =>
  ({ id, volumeInfo: { title: "", ...info } }) as GoogleBooksVolume;

describe("workKey", () => {
  it("matches reordered titles and accent or case differences", () => {
    expect(
      workKey(
        "A origem da família, do Estado e da propriedade privada",
        "Friedrich Engels",
      ),
    ).toBe(
      workKey(
        "A Origem da Familia, da Propriedade Privada e do Estado",
        "F. Engels",
      ),
    );
  });

  it("separates works by different authors", () => {
    expect(workKey("Tudo é rio", "Carla Madeira")).not.toBe(
      workKey("Tudo é rio", "Outro Autor"),
    );
  });
});

describe("editionScore", () => {
  it("prefers known publishers with covers over self-published ones", () => {
    const boitempo = vol("a", {
      publisher: "Boitempo Editorial",
      imageLinks: { thumbnail: "x" },
    });
    const selfPub = vol("b", {
      publisher: "Clube de Autores",
      imageLinks: { thumbnail: "x" },
    });
    expect(editionScore(boitempo)).toBeGreaterThan(editionScore(selfPub));
  });
});

describe("groupWorks", () => {
  const engels = (id: string, publisher?: string) =>
    vol(id, {
      title: "A origem da família, do Estado e da propriedade privada",
      authors: ["Friedrich Engels"],
      publisher,
      imageLinks: { thumbnail: "x" },
    });

  it("groups editions, ranks the best one first and drops non-matching works", () => {
    const works = groupWorks(
      [
        engels("self", "Clube de Autores"),
        vol("other", {
          title: "Negócios familiares",
          authors: ["X"],
          publisher: "Y",
        }),
        engels("boitempo", "Boitempo Editorial"),
        engels("nopub"),
      ],
      "a origem da família",
    );
    expect(works).toHaveLength(1);
    expect(works[0].main.id).toBe("boitempo");
    expect(works[0].editions.map((e) => e.id)).toEqual(["boitempo", "self"]);
  });
});

describe("toIsbn13", () => {
  it("converts ISBN-10 and keeps ISBN-13", () => {
    expect(toIsbn13("6555871784")).toBe("9786555871784");
    expect(toIsbn13("978-65-5587-178-4")).toBe("9786555871784");
    expect(toIsbn13("123")).toBeNull();
    expect(toIsbn13(null)).toBeNull();
  });
});

describe("cleanAuthor", () => {
  it("drops catalog dates and flips surname-first names", () => {
    expect(cleanAuthor("Carla Madeira, 1964-")).toBe("Carla Madeira");
    expect(cleanAuthor("Machado de Assis (1839-1908)")).toBe(
      "Machado de Assis",
    );
    expect(cleanAuthor("Assis, Machado de, 1839-1908.")).toBe(
      "Machado de Assis",
    );
    expect(cleanAuthor("Friedrich Engels")).toBe("Friedrich Engels");
    expect(cleanAuthor("Carla Madeira Su00e9rio")).toBe("Carla Madeira Sério");
    expect(cleanAuthor("Martin Luther King, Jr.")).toBe(
      "Martin Luther King, Jr.",
    );
  });
});

describe("publisherCore", () => {
  it("drops generic words from publisher names", () => {
    expect(publisherCore("Editora Rocco")).toBe("Rocco");
    expect(publisherCore("Boitempo Editorial")).toBe("Boitempo");
    expect(publisherCore("Companhia das Letras")).toBe("Companhia das Letras");
    expect(publisherCore("Editora")).toBe("Editora");
  });
});

describe("asIsbn", async () => {
  const { asIsbn } = await import("@/lib/google-books");
  it("recognizes ISBN-10 and ISBN-13 and ignores other text", () => {
    expect(asIsbn("978-65-5587-178-4")).toBe("9786555871784");
    expect(asIsbn("6555871784")).toBe("9786555871784");
    expect(asIsbn("1984")).toBeNull();
    expect(asIsbn("12345678901234")).toBeNull();
  });
});

describe("sameTitle", () => {
  it("matches the same title with a subtitle or different casing", () => {
    expect(sameTitle("Menino de engenho", "MENINO DE ENGENHO: romance")).toBe(
      true,
    );
    expect(sameTitle("O Cortiço", "o cortico")).toBe(true);
  });

  it("rejects different books that share an ISBN", () => {
    expect(sameTitle("Vida de droga", "Menino de engenho")).toBe(false);
  });
});

describe("volumes, suffixes and short titles", () => {
  const key = (title: string, author = "Hiromu Arakawa") =>
    workKey(title, author);

  it("separates volumes written between parentheses", () => {
    expect(key("Fullmetal Alchemist (Vol. 1)")).not.toBe(
      key("Fullmetal Alchemist (Vol. 2)"),
    );
    expect(key("Fullmetal Alchemist (Vol. 1)")).toBe(
      key("Fullmetal Alchemist, Volume 1"),
    );
    expect(key("Fullmetal Alchemist (v. 01)")).toBe(
      key("Fullmetal Alchemist Vol. 1"),
    );
    expect(
      sameTitle("Fullmetal Alchemist (Vol. 1)", "Fullmetal Alchemist (Vol. 2)"),
    ).toBe(false);
  });

  it("still ignores the series name between parentheses", () => {
    expect(key("A Pedra Filosofal (Harry Potter, #1)")).toBe(
      key("A Pedra Filosofal"),
    );
    expect(key("Duna (Edição especial)")).toBe(key("Duna"));
  });

  it("treats Junior and Jr. as the same name", () => {
    expect(workKey("Torto Arado", "Itamar Vieira Jr.")).toBe(
      workKey("Torto Arado", "Itamar Vieira Júnior"),
    );
  });

  it("handles titles made only of stopwords", () => {
    expect(sameTitle("Nós", "NÓS")).toBe(true);
    expect(sameTitle("Em", "Nós")).toBe(false);
    expect(workKey("Nós", "Ievguêni Zamiátin")).toBe("nos|zamiatin");
  });

  it("lists the old spellings and flags the ones that lose the volume", () => {
    const { same, withoutVolume } = legacyWorkKeys(
      "Berserk Vol. 1",
      "Kentaro Miura",
    );
    expect(same).toContain("1 berserk volume|miura");
    expect(same).toContain("1 berserk v|miura");
    expect(same).not.toContain("berserk|miura");
    expect(withoutVolume).toEqual(["berserk|miura"]);
    expect(legacyWorkKeys("Duna", "Frank Herbert")).toEqual({
      same: [],
      withoutVolume: [],
    });
  });
});
