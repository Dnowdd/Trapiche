import type { Metadata } from "next";
import BookView, {
  bookMetadata,
} from "@/app/(public)/book/[id]/_components/book-page";
import { getPublicBook } from "@/lib/queries/book-page";
import { PLACEHOLDER } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return [{ id: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const bundle = await getPublicBook((await params).id, "stored");
  const metadata = bookMetadata(bundle);
  const cover = bundle?.data?.book.coverUrl;
  if (!cover) return metadata;
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, images: [cover] },
  };
}

export default async function BookPage({ params }: Props) {
  return <BookView bundle={await getPublicBook((await params).id, "stored")} />;
}
