import AuthorView, {
  authorMetadata,
} from "@/app/(public)/_components/author-page";
import { PLACEHOLDER } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ name: string }>;
}

export function generateStaticParams() {
  return [{ name: PLACEHOLDER }];
}

export function generateMetadata({ params }: Props) {
  return authorMetadata(params, "visitor");
}

export default function AuthorPage({ params }: Props) {
  return <AuthorView params={params} reach="visitor" />;
}
