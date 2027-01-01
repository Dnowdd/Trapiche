import type { Metadata } from "next";
import { getDashboard } from "@/lib/queries/dashboard";
import { getForYou } from "@/lib/queries/home-shelves";
import { hasBlocks } from "@/lib/blocks";
import { getSession } from "@/lib/session";
import Dashboard from "../_components/dashboard";
import ForYou from "../_components/for-you";
import Landing, { shell } from "../_components/landing";
import Lists, { ReaderLists } from "../_components/lists";
import Popular from "../_components/popular";
import Reviews, { ReaderReviews } from "../_components/reviews";
import ThemeShelves from "../_components/theme-shelves";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function Home() {
  const session = await getSession();
  if (!session) return <Landing />;
  const userId = session.user.id;
  const [blocks, dashboard, forYou] = await Promise.all([
    hasBlocks(userId),
    getDashboard(userId),
    getForYou(userId),
  ]);
  const onDashboard = [...dashboard.readingNow, ...dashboard.pile].map(
    ({ book }) => book.id,
  );
  const above = [...onDashboard, ...forYou.map(({ book }) => book.id)];
  return (
    <div data-responsive className={`${shell} pb-16 md:pb-20`}>
      <Dashboard data={dashboard} />
      <div className="flex flex-col gap-14 md:gap-20 mt-12 md:mt-16">
        <ForYou userId={userId} taken={onDashboard} />
        <Popular taken={above} />
        <ThemeShelves userId={userId} taken={above} />
        {blocks ? <ReaderLists viewerId={userId} /> : <Lists members />}
        {blocks ? <ReaderReviews viewerId={userId} /> : <Reviews members />}
      </div>
    </div>
  );
}
