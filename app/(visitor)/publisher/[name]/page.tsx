import PublisherView, {
  publisherMetadata,
} from "@/app/(public)/_components/publisher-page";
import { PLACEHOLDER } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ name: string }>;
}

export function generateStaticParams() {
  return [{ name: PLACEHOLDER }];
}

export function generateMetadata({ params }: Props) {
  return publisherMetadata(params);
}

export default function PublisherPage({ params }: Props) {
  return <PublisherView params={params} reach="visitor" />;
}
