import SeriesView, {
  seriesMetadata,
  viewerSeries,
} from "../../../_components/series-page";
import { PLACEHOLDER } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props) {
  return seriesMetadata((await viewerSeries((await params).slug)).series);
}

export default async function SeriesPage({ params }: Props) {
  return <SeriesView {...await viewerSeries((await params).slug)} />;
}
