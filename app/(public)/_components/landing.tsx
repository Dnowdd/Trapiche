import { cacheLife } from "next/cache";
import { getFeaturedBooks } from "@/app/catalog";
import { JsonLd, websiteJsonLd } from "@/lib/seo";
import { shuffle } from "@/lib/utils";
import Features, { ImportCall } from "./features";
import Hero from "./hero";
import Lists from "./lists";
import Popular from "./popular";
import Quote from "./quote";
import Reviews from "./reviews";

export const shell =
  "bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden";

async function heroBooks() {
  "use cache";
  cacheLife("hours");
  return shuffle(await getFeaturedBooks()).slice(0, 3);
}

export default async function Landing() {
  const books = await heroBooks();
  return (
    <div data-responsive className={shell}>
      <JsonLd data={websiteJsonLd()} />
      <Hero books={books} />
      <div className="pt-16 md:pt-24 flex flex-col gap-20 md:gap-28">
        <Features books={books} />
        <Popular />
        <Reviews />
        <Lists invite={false} />
        <ImportCall />
      </div>
      <Quote />
    </div>
  );
}
