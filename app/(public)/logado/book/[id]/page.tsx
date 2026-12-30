import BookView, {
  bookMetadata,
} from "@/app/(public)/book/[id]/_components/book-page";
import HiddenBook from "@/app/(public)/book/[id]/_components/hidden-book";
import { HIDDEN_TITLE } from "@/lib/hidden-books";
import { getHiddenBook, getViewerBook } from "@/lib/queries/book-page";
import { PLACEHOLDER } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return [{ id: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const bundle = await getViewerBook(id);
  if (!bundle && (await getHiddenBook(id))) return { title: HIDDEN_TITLE };
  return bookMetadata(bundle);
}

export default async function BookPage({ params }: Props) {
  const { id } = await params;
  const bundle = await getViewerBook(id);
  const hidden = bundle ? null : await getHiddenBook(id);
  return hidden ? <HiddenBook book={hidden} /> : <BookView bundle={bundle} />;
}
