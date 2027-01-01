import { getThemeShelves } from "@/lib/queries/home-shelves";
import ThemeTabs from "./theme-tabs";

export default async function ThemeShelves({
  userId,
  taken,
}: {
  userId: string;
  taken: string[];
}) {
  const shelves = await getThemeShelves(userId).catch(() => []);
  if (shelves.length === 0) return null;
  return (
    <ThemeTabs
      taken={taken}
      shelves={shelves.map(({ heading, books }) => ({
        heading,
        books: books.map(
          ({ id, title, author, pages, glyph, palette, coverUrl }) => ({
            id,
            title,
            author,
            pages,
            glyph,
            palette,
            coverUrl,
          }),
        ),
      }))}
    />
  );
}
