import type { Metadata } from "next";
import { getDashboard } from "@/lib/queries/dashboard";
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
  const blocks = await hasBlocks(userId);
  return (
    <div data-responsive className={`${shell} pb-16 md:pb-20`}>
      <Dashboard data={await getDashboard(userId)} />
      <div className="flex flex-col gap-16 md:gap-20 mt-12 md:mt-16">
        <ForYou userId={userId} />
        <Popular />
        <ThemeShelves userId={userId} />
        {blocks ? <ReaderLists viewerId={userId} /> : <Lists members />}
        {blocks ? <ReaderReviews viewerId={userId} /> : <Reviews members />}
      </div>
    </div>
  );
}
