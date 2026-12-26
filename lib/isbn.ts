const sum = (digits: string, weight: (i: number) => number) =>
  [...digits].reduce(
    (total, d, i) => total + (d === "X" ? 10 : Number(d)) * weight(i),
    0,
  );

export function parseIsbn(text: string) {
  const isbn = text.replace(/[\s-]/g, "").toUpperCase();
  if (/^97[89]\d{10}$/.test(isbn))
    return sum(isbn, (i) => (i % 2 ? 3 : 1)) % 10 === 0 ? isbn : null;
  if (/^\d{9}[\dX]$/.test(isbn))
    return sum(isbn, (i) => 10 - i) % 11 === 0 ? isbn : null;
  return null;
}
