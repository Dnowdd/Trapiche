const QUERY_MIN = 2;
const RESULTS = 8;

interface City {
  label: string;
  key: string;
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}|]+/gu, " ")
    .trim();

let loading: Promise<City[]> | null = null;

async function load() {
  const { default: data } = await import("./data/cities.json");
  return data.cities.split("\n").map((line) => ({
    label: line.split("|", 1)[0],
    key: `|${fold(line)}`,
  }));
}

export async function searchCities(query: string) {
  const wanted = fold(query.slice(0, 60)).replaceAll("|", " ").trim();
  if (wanted.length < QUERY_MIN) return [];
  loading ??= load().catch((err) => {
    loading = null;
    throw err;
  });
  const starts: string[] = [];
  const within: string[] = [];
  for (const { label, key } of await loading) {
    if (key.includes(`|${wanted}`)) {
      if (starts.push(label) === RESULTS) break;
    } else if (within.length < RESULTS && key.includes(` ${wanted}`)) {
      within.push(label);
    }
  }
  return [...starts, ...within].slice(0, RESULTS);
}
