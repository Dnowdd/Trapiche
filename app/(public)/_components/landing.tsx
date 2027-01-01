import { cacheLife } from "next/cache";
import { getFeaturedBooks } from "@/app/catalog";
import { JsonLd, websiteJsonLd } from "@/lib/seo";
import { shuffle } from "@/lib/utils";
import Hero from "./hero";
import HowItWorks from "./how-it-works";
import Lists from "./lists";
import Popular from "./popular";
import Quote from "./quote";
import Reviews from "./reviews";
import Showcase from "./showcase";
import ThemesStrip from "./themes-strip";

export const shell =
  "bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden";

async function pickBooks() {
  "use cache";
  cacheLife("hours");
  return shuffle(await getFeaturedBooks(60)).slice(0, 24);
}

export default async function Landing() {
  const books = await pickBooks();
  return (
    <div data-responsive className={shell}>
      <JsonLd data={websiteJsonLd()} />
      <Hero books={books.slice(0, 3)} />
      <div className="flex flex-col gap-16 md:gap-20">
        <HowItWorks books={books.slice(3, 12)} />
        <Showcase books={books} />
        <ThemesStrip />
        <Lists invite={false} />
        <Popular />
        <Reviews />
      </div>
      <Quote />
    </div>
  );
}
