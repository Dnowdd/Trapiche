import BookView, {
  bookMetadata,
} from "@/app/(public)/book/[id]/_components/book-page";
import { getPublicBook } from "@/lib/queries/book-page";
import { listedBooks } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return listedBooks();
}

export async function generateMetadata({ params }: Props) {
  return bookMetadata(await getPublicBook((await params).id));
}

export default async function BookPage({ params }: Props) {
  return <BookView bundle={await getPublicBook((await params).id)} />;
}
