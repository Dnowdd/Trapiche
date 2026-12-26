import SeriesView, {
  publicSeries,
  seriesMetadata,
} from "@/app/(public)/_components/series-page";
import { listedSeries } from "@/lib/queries/listed";

interface Props {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return listedSeries();
}

export async function generateMetadata({ params }: Props) {
  return seriesMetadata(await publicSeries((await params).slug));
}

export default async function SeriesPage({ params }: Props) {
  const series = await publicSeries((await params).slug);
  return <SeriesView series={series} loggedIn={false} />;
}
