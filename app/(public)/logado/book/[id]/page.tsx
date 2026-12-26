import BookView, {
  bookMetadata,
} from "@/app/(public)/book/[id]/_components/book-page";
import { getViewerBook } from "@/lib/queries/book-page";
import { PLACEHOLDER } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return [{ id: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props) {
  return bookMetadata(await getViewerBook((await params).id));
}

export default async function BookPage({ params }: Props) {
  return <BookView bundle={await getViewerBook((await params).id)} />;
}
