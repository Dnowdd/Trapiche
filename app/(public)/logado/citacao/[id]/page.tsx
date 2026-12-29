import { notFound } from "next/navigation";
import QuotePage, {
  generateMetadata as quoteMetadata,
} from "@/app/(visitor)/citacao/[id]/page";
import { PLACEHOLDER } from "@/lib/queries/listed";
import { canSeeQuote } from "@/lib/queries/quotes";
import { getViewerId } from "@/lib/session";

interface Props {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return [{ id: PLACEHOLDER }];
}

async function hidden({ params }: Props) {
  const [{ id }, viewerId] = await Promise.all([params, getViewerId()]);
  return viewerId != null && !(await canSeeQuote(id, viewerId));
}

export async function generateMetadata(props: Props) {
  return (await hidden(props)) ? {} : quoteMetadata(props);
}

export default async function ReaderQuotePage(props: Props) {
  if (await hidden(props)) notFound();
  return <QuotePage {...props} />;
}
