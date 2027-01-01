import { describe, expect, it } from "vitest";
import {
  decodeCsv,
  detectSource,
  mapRows,
  mapShelf,
  parseCsv,
  parseDate,
  parseRating,
  ratingScale,
  TEMPLATE_CSV,
} from "@/lib/import/csv";

const GOODREADS = [
  "Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies",
  '1,"Grande Sertão: Veredas","João Guimarães Rosa","Rosa, João Guimarães",,"=""8535908773""","=""9788535908770""",5,4.3,Cia,Paperback,600,2001,1956,2024/03/10,2024/01/02,"clássicos, read","clássicos (#1), read (#3)",read,"Uma travessia.<br/>Inesquecível.",,,1,0',
  '2,"Torto Arado","Itamar Vieira Junior",,,"=""""","=""""",0,4.5,Todavia,Paperback,264,2019,2019,,2024/02/01,"clube-do-livro, to-read","",to-read,,,,0,0',
  '3,"Livro largado","Fulano",,,,,2,3,,,,,,,2024/02/01,did-not-finish,,did-not-finish,,,,0,0',
].join("\n");

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF and BOM", () => {
    const rows = parseCsv('﻿a,b\r\n"x, y","he said ""oi"""\r\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["x, y", 'he said "oi"'],
    ]);
  });

  it("detects semicolon-separated files", () => {
    expect(parseCsv("titulo;autor\nDom Casmurro;Machado")).toEqual([
      ["titulo", "autor"],
      ["Dom Casmurro", "Machado"],
    ]);
  });

  it("keeps line breaks inside quoted fields", () => {
    expect(parseCsv('t,r\nA,"linha 1\nlinha 2"')[1]).toEqual([
      "A",
      "linha 1\nlinha 2",
    ]);
  });
});

describe("mapRows", () => {
  it("maps a Goodreads export", () => {
    const { source, rows } = mapRows(parseCsv(GOODREADS));
    expect(source).toBe("GOODREADS");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({
      title: "Grande Sertão: Veredas",
      author: "João Guimarães Rosa",
      isbn: "9788535908770",
      shelf: "READ",
      rating: 5,
      review: "Uma travessia.\nInesquecível.",
      spoiler: false,
      dateRead: "2024-03-10",
      tags: ["clássicos"],
    });
    expect(rows[1]).toMatchObject({
      shelf: "WANT",
      rating: null,
      isbn: null,
      tags: ["clube do livro"],
    });
    expect(rows[2].shelf).toBe("ABANDONED");
  });

  it("maps a Portuguese spreadsheet", () => {
    const { source, rows } = mapRows(
      parseCsv(
        "Título;Autor;ISBN;Estante;Nota;Data de leitura\nVidas Secas;Graciliano Ramos;8501000000;Lido;9;12/05/2023\nO Cortiço;Aluísio Azevedo;;Quero ler;;",
      ),
    );
    expect(source).toBe("CSV");
    expect(rows[0]).toMatchObject({
      shelf: "READ",
      rating: 4.5,
      dateRead: "2023-05-12",
      isbn: "9788501000002",
    });
    expect(rows[1].shelf).toBe("WANT");
  });

  it("infers read when only a finish date exists", () => {
    const { rows } = mapRows(parseCsv("title,date read\nX,2022-01-05"));
    expect(rows[0].shelf).toBe("READ");
  });

  it("reports a missing title column", () => {
    expect(mapRows(parseCsv("autor,isbn\nA,1")).missingTitle).toBe(true);
  });
});

describe("helpers", () => {
  it("maps shelf names in both languages", () => {
    expect(mapShelf("currently-reading")).toBe("READING");
    expect(mapShelf("Relendo")).toBe("REREADING");
    expect(mapShelf("Abandonei")).toBe("ABANDONED");
    expect(mapShelf("favoritos")).toBeNull();
  });

  it("parses and validates dates", () => {
    expect(parseDate("2024/2/29")).toBe("2024-02-29");
    expect(parseDate("31/02/2024")).toBeNull();
    expect(parseDate("1999")).toBe("1999");
    expect(parseDate("ontem")).toBeNull();
  });

  it("detects the source by headers", () => {
    expect(detectSource(["Title", "Exclusive Shelf"])).toBe("GOODREADS");
    expect(detectSource(["name", "writer"])).toBe("CSV");
    expect(detectSource(["titulo", "autor"], "estante-skoob.csv")).toBe(
      "SKOOB",
    );
  });
});

describe("decodeCsv", () => {
  const text = "Título;Autor\nGrande Sertão;João “Rosa”";

  it("reads UTF-8, UTF-16 with BOM and Windows-1252", () => {
    const utf8 = new TextEncoder().encode(text);
    expect(decodeCsv(utf8)).toBe(text);

    const le = Buffer.from(`\uFEFF${text}`, "utf16le");
    expect(decodeCsv(new Uint8Array(le))).toBe(text);
    expect(decodeCsv(new Uint8Array(Buffer.from(le).swap16()))).toBe(text);

    const ansi = Buffer.from(
      text.replace("“", "\x93").replace("”", "\x94"),
      "latin1",
    );
    expect(decodeCsv(new Uint8Array(ansi))).toBe(text);
  });

  it("ships the template with a BOM so Excel keeps the accents", () => {
    expect(TEMPLATE_CSV.startsWith("\uFEFF")).toBe(true);
    const { rows, unknownShelves } = mapRows(parseCsv(TEMPLATE_CSV));
    expect(rows).toHaveLength(2);
    expect(unknownShelves).toEqual([]);
  });

  it("ignores the sep line and uses its delimiter", () => {
    expect(parseCsv("sep=;\r\ntitulo;autor\r\nEm, casa;Kim")).toEqual([
      ["titulo", "autor"],
      ["Em, casa", "Kim"],
    ]);
  });
});

describe("ratings", () => {
  const ratings = (values: string[]) =>
    mapRows(parseCsv(`titulo;nota\n${values.map((v) => `X;${v}`).join("\n")}`));

  it("decides the scale by the whole column", () => {
    const ten = ratings(["6", "5", "4", "10", "7,5"]);
    expect(ten.scale).toBe(10);
    expect(ten.rows.map((r) => r.rating)).toEqual([3, 2.5, 2, 5, 4]);
    const five = ratings(["5", "4,5", "0", ""]);
    expect(five.scale).toBe(5);
    expect(five.rows.map((r) => r.rating)).toEqual([5, 4.5, null, null]);
    expect(ratings(["", ""]).scale).toBeNull();
  });

  it("reads fractions and stars without changing the scale", () => {
    const { scale, rows } = ratings(["8/10", "4 de 5", "★★★★", "★★★½", "3"]);
    expect(scale).toBe(5);
    expect(rows.map((r) => r.rating)).toEqual([4, 4, 4, 3.5, 3]);
    expect(parseRating("★★★☆☆", 5)).toBe(3);
    expect(parseRating("-1", 5)).toBeNull();
    expect(parseRating("3/0", 5)).toBeNull();
    expect(ratingScale(["85", "100"])).toBe(100);
  });
});

describe("partial and future dates", () => {
  it("keeps only the precision the file has", () => {
    expect(parseDate("2020")).toBe("2020");
    expect(parseDate("03/2024")).toBe("2024-03");
    expect(parseDate("2024-03")).toBe("2024-03");
    expect(parseDate("10/03/24")).toBe("2024-03-10");
    expect(parseDate("10/03/98")).toBe("1998-03-10");
    expect(parseDate("13/2024")).toBeNull();
  });

  it("drops dates in the future and counts them", () => {
    const next = new Date().getUTCFullYear() + 1;
    expect(parseDate(String(next))).toBeNull();
    expect(parseDate("31/12/2099")).toBeNull();
    const result = mapRows(
      parseCsv(`titulo;lido em\nA;31/12/2099\nB;ontem\nC;2020\nD;`),
    );
    expect(result.ignoredDates).toBe(2);
    expect(result.rows.map((r) => r.dateRead)).toEqual([
      null,
      null,
      "2020",
      null,
    ]);
  });
});

describe("shelves", () => {
  it("knows common names in both languages", () => {
    for (const s of ["Já li", "Relido", "Lidos"])
      expect(mapShelf(s)).toBe("READ");
    for (const s of ["Para ler", "to-read", "Não lido"])
      expect(mapShelf(s)).toBe("WANT");
    for (const s of ["did-not-finish", "dnf", "abandoned", "on-hold"])
      expect(mapShelf(s)).toBe("ABANDONED");
  });

  it("turns an unknown shelf into a tag and reports it", () => {
    const { rows, unknownShelves } = mapRows(
      parseCsv(
        "titulo;estante;tags;lido em\nA;Emprestados;emprestados, ficção;\nB;Emprestados;;\nC;Sebo;;2020\nD;lido;;",
      ),
    );
    expect(rows.map((r) => r.shelf)).toEqual([null, null, "READ", "READ"]);
    expect(rows.map((r) => r.tags)).toEqual([
      ["Emprestados", "ficção"],
      ["Emprestados"],
      ["Sebo"],
      [],
    ]);
    expect(unknownShelves).toEqual([{ name: "Emprestados", count: 2 }]);
  });
});

describe("limits and warnings", () => {
  it("says how many books the file has beyond the limit", () => {
    const { rows, total } = mapRows(
      parseCsv(`titulo\n${"Livro\n".repeat(5003)}`),
    );
    expect(rows).toHaveLength(5000);
    expect(total).toBe(5003);
  });

  it("cleans tags the way the app does", () => {
    const { rows } = mapRows(
      parseCsv("titulo;tags\nA;#ficção, clube   do livro, Ficção, ##, #"),
    );
    expect(rows[0].tags).toEqual(["ficção", "clube do livro"]);
  });

  it("reads the spoiler column only for rows with a review", () => {
    const { rows } = mapRows(
      parseCsv(
        "titulo;resenha;spoiler\nA;Morre;true\nB;Vive;\nC;;sim\nD;Some;Sim",
      ),
    );
    expect(rows.map((r) => r.spoiler)).toEqual([true, false, false, true]);
  });

  it("counts reviews without a rating", () => {
    const { unratedReviews } = mapRows(
      parseCsv("titulo;nota;resenha\nA;;Texto\nB;4;Texto\nC;0;Texto\nD;;"),
    );
    expect(unratedReviews).toBe(2);
  });
});
