import { shuffle } from "@/lib/utils";
import Hero from "./_components/hero";
import HowItWorks from "./_components/how-it-works";
import Lists from "./_components/lists";
import Popular from "./_components/popular";
import Quote from "./_components/quote";
import Reviews from "./_components/reviews";
import { getFeaturedBooks } from "@/app/catalog";
import { getSession } from "@/lib/session";
import { getDashboard } from "@/lib/queries/dashboard";
import Dashboard from "./_components/dashboard";
import ForYou from "./_components/for-you";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Personal from "@/components/shared/personal";
import { PageSpinner } from "@/components/shared/skeleton";
import { JsonLd, websiteJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const shell =
  "bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden";

async function landingBooks() {
  "use cache";
  cacheLife("hours");
  return shuffle(await getFeaturedBooks());
}

async function loadDashboard() {
  const session = await getSession();
  if (!session) return null;
  return {
    userId: session.user.id,
    data: await getDashboard(session.user.id),
  };
}

async function Landing() {
  const books = await landingBooks();
  return (
    <div data-responsive className={shell}>
      <JsonLd data={websiteJsonLd()} />
      <Hero books={books} />
      <div className="flex flex-col gap-16 md:gap-20">
        <HowItWorks />
        <Lists />
        <Popular />
        <Reviews />
      </div>
      <Quote />
    </div>
  );
}

export default function Home() {
  return (
    <Personal
      anonymous={null}
      fallback={<PageSpinner />}
      load={loadDashboard}
      render={(home) =>
        home ? (
          <div data-responsive className={`${shell} pb-16 md:pb-20`}>
            <Dashboard data={home.data} />
            <div className="flex flex-col gap-16 md:gap-20 mt-12 md:mt-16">
              <ForYou userId={home.userId} />
              <Popular />
              <Lists />
              <Reviews />
            </div>
          </div>
        ) : (
          <Landing />
        )
      }
    />
  );
}
