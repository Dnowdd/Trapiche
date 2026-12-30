#!/usr/bin/env node
import { createReadStream } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_PATH = path.join(ROOT, "lib/data/cities.json");
const LABEL_MAX = 60;
const BRAZIL_BOOST = 20;
const BRAZILIAN_NAMES = new Map([["5128581", "Nova York"]]);
const NOT_A_CITY = new Set(["PPLX", "PPLH", "PPLQ", "PPLW"]);

const source = process.argv[2];
if (!source) {
  console.error("Uso: node scripts/build-cities.mjs <pasta com os dados>");
  process.exit(1);
}
const file = (name) => path.join(source, name);
const rows = (text) =>
  text
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));
const fold = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

async function brazil() {
  const towns = JSON.parse(await readFile(file("ibge.json"), "utf8"));
  const [estimate] = JSON.parse(await readFile(file("pop.json"), "utf8"));
  const people = new Map(
    estimate.resultados[0].series.map((s) => [
      s.localidade.id,
      Number(Object.values(s.serie)[0]) || 0,
    ]),
  );
  return towns.map((t) => ({
    label: `${t["municipio-nome"]}, ${t["UF-sigla"]}`,
    alias: "",
    weight: (people.get(String(t["municipio-id"])) ?? 0) * BRAZIL_BOOST,
  }));
}

async function portugueseNames(wanted) {
  const best = new Map();
  const lines = createInterface({
    input: createReadStream(file("alternateNamesV2.txt")),
  });
  for await (const line of lines) {
    if (!line.includes("\tpt")) continue;
    const [, id, lang, name, preferred, short, colloquial, historic] =
      line.split("\t");
    if ((lang !== "pt" && lang !== "pt-BR") || !wanted.has(id)) continue;
    if (historic === "1") continue;
    const known = best.get(id) ?? { name: "", score: -1, all: [] };
    known.all.push(name);
    best.set(id, known);
    if (colloquial === "1") continue;
    const score =
      (lang === "pt-BR" ? 4 : 0) +
      (preferred === "1" ? 2 : 0) +
      (short === "1" ? 0 : 1);
    if (score > known.score) Object.assign(known, { name, score });
  }
  return best;
}

async function world() {
  const regions = new Map(
    rows(await readFile(file("admin1.txt"), "utf8")).map(([code, name]) => [
      code,
      name,
    ]),
  );
  const countryName = new Intl.DisplayNames(["pt-BR"], { type: "region" });
  const cities = rows(await readFile(file("cities15000.txt"), "utf8"))
    .filter((c) => c[8] !== "BR" && !NOT_A_CITY.has(c[7]))
    .map((c) => ({
      id: c[0],
      name: c[1],
      country: c[8],
      region: regions.get(`${c[8]}.${c[10]}`),
      people: Number(c[14]) || 0,
    }));
  const names = await portugueseNames(new Set(cities.map((c) => c.id)));
  const named = cities.map((c) => {
    const name = BRAZILIAN_NAMES.get(c.id) || names.get(c.id)?.name || c.name;
    const country = countryName.of(c.country);
    return {
      ...c,
      place: name,
      others: [c.name, ...(names.get(c.id)?.all ?? [])],
      country,
      label: name === country ? name : `${name}, ${country}`,
    };
  });
  const uses = new Map();
  for (const c of named) uses.set(c.label, (uses.get(c.label) ?? 0) + 1);
  return named.map((c) => ({
    label:
      uses.get(c.label) > 1 && c.region && c.region !== c.place
        ? `${c.place}, ${c.region}, ${c.country}`
        : c.label,
    alias: [...new Map(c.others.map((n) => [fold(n), n]))]
      .filter(([folded]) => folded !== fold(c.place))
      .map(([, n]) => n)
      .join("|"),
    weight: c.people,
  }));
}

const all = (await Promise.all([brazil(), world()]))
  .flat()
  .filter((c) => c.label.length <= LABEL_MAX)
  .sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label, "pt"));

const lines = [
  ...new Map(
    all.toReversed().map((c) => [c.label, c.alias && `|${c.alias}`]),
  ).entries(),
]
  .map(([label, alias]) => label + alias)
  .toReversed();

await writeFile(OUT_PATH, `${JSON.stringify({ cities: lines.join("\n") })}\n`);
console.log(`${lines.length} cidades em ${path.relative(ROOT, OUT_PATH)}`);
