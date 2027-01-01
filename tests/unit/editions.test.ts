import { describe, expect, it } from "vitest";
import {
  cleanAuthor,
  editionScore,
  groupWorks,
  legacyWorkKeys,
  sameBookTitle,
  sameTitle,
  tidyTitle,
  withoutPromo,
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

describe("subtitles inside the title", () => {
  const book = (id: string, title: string, author: string, subtitle?: string) =>
    vol(id, { title, subtitle, authors: [author], publisher: "Editora" });

  it("joins them only when a record names the subtitle", () => {
    const mindset = [
      book("a", "Mindset: a nova psicologia do sucesso", "Carol S. Dweck"),
      book("b", "Mindset", "Carol Dweck", "A nova psicologia do sucesso"),
    ];
    expect(groupWorks(mindset, "")).toHaveLength(1);
    const dune = [
      book("a", "Duna: a casa Atreides", "Brian Herbert"),
      book("b", "Duna", "Frank Herbert"),
    ];
    expect(groupWorks(dune, "")).toHaveLength(2);
  });

  it("keeps the volumes of a series apart", () => {
    const rings = [
      book("a", "O Senhor dos Anéis: As duas torres", "J.R.R. Tolkien"),
      book("b", "O Senhor dos Anéis", "J.R.R. Tolkien", "O retorno do rei"),
    ];
    expect(groupWorks(rings, "")).toHaveLength(2);
    expect(
      sameBookTitle(
        { title: "Berserk: Vol. 2" },
        { title: "Berserk", subtitle: "Vol. 2" },
      ),
    ).toBe(false);
  });
});

describe("missTerm", async () => {
  const { missTerm } = await import("@/lib/search-misses");
  it("joins the same search written in different ways", () => {
    expect(missTerm("  Tudo É  Rio ")).toBe(missTerm("tudo e rio"));
    expect(missTerm("978-65-5587-178-4")).toBe("9786555871784");
  });

  it("never keeps what looks like personal data", () => {
    expect(missTerm("leitora@example.com")).toBeNull();
    expect(missTerm("(11) 98765-4321")).toBeNull();
    expect(missTerm("123.456.789-00")).toBeNull();
    expect(missTerm("ab")).toBeNull();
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

describe("withoutPromo", () => {
  it.each([
    ["Chupim | Altamente recomendável pela FNLIJ 2026", "Chupim"],
    ["Chupim I Altamente recomendável - FNLIJ 2026", "Chupim"],
    ["Livros infantis - Altamente Recomendável FNLIJ", "Livros infantis"],
    ["Torto arado (vencedor do prêmio Jabuti)", "Torto arado"],
    ["Torto arado - Romance vencedor do prêmio Jabuti", "Torto arado"],
    [
      "As intermitências da morte (Best-seller do autor)",
      "As intermitências da morte",
    ],
    [
      "Trono de Vidro (Best-seller internacional) Vol. 3",
      "Trono de Vidro Vol. 3",
    ],
  ])("cleans %s", (title, clean) => {
    expect(withoutPromo(title)).toBe(clean);
  });

  it.each([
    "A incrível história do best-seller da Amazon",
    "As intermitências da morte",
    "Do autor ao leitor",
    "O Senhor dos Anéis - A Sociedade do Anel (edição de luxo)",
    "Henrique VI - Parte I - O rei menino",
    "Como escrever um best-seller - Do rascunho à livraria",
    "Altamente recomendável",
  ])("keeps %s", (title) => {
    expect(withoutPromo(title)).toBe(title);
  });
});

describe("tidyTitle", () => {
  it.each([
    ["PERTO DO CORAÇÃO SELVAGEM -(EURO 11.47)", "Perto do Coração Selvagem"],
    [
      "The Witch of Portobello: A Novel Reprint Edition by Coelho, Paulo [Paperback]",
      "The Witch of Portobello: A Novel",
    ],
    [
      "Aprendizagem ou o Livro dos Prazeres, Uma",
      "Uma Aprendizagem ou o Livro dos Prazeres",
    ],
    [
      "A hora da estrela graphic novel (MOBI)",
      "A hora da estrela graphic novel",
    ],
    ["A Mão Misteriosa - Formato Convencional", "A Mão Misteriosa"],
  ])("drops what a shop added to %s", (title, tidy) => {
    expect(tidyTitle(title)).toBe(tidy);
  });

  it.each([
    "1984",
    "Marcelo, Marmelo, Martelo",
    "Edição de bolso",
    "O Misterioso Caso de Styles (The Mysterious Affair at Styles)",
    "(MOBI)",
  ])("leaves %s alone", (title) => {
    expect(tidyTitle(title)).toBe(title);
  });
});
