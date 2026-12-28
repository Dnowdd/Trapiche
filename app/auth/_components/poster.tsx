"use client";

import { useState } from "react";
import BookCover from "@/components/shared/book-cover";
import Logo from "@/components/shared/logo";
import Sea from "@/components/shared/sea";
import { shuffle } from "@/lib/utils";
import type { Book } from "@/lib/types/book";

const SLOTS = [
  "w-[29%]",
  "w-[34%]",
  "w-[27%] origin-bottom-left rotate-6 translate-x-1",
];
const POSTS = ["6%", "38%", "70%"];

export default function Poster({ books }: { books: Book[] }) {
  const [picked, setPicked] = useState(() => books.slice(0, 3));

  return (
    <aside className="relative overflow-hidden min-h-screen bg-[#ffe767] text-[#343600] max-[920px]:hidden flex flex-col">
      <div className="px-14 pt-12">
        <Logo className="text-[28px]" />
        <figure className="m-0 mt-14 max-w-[30ch]">
          <blockquote className="m-0 font-display font-medium text-[24px] leading-[1.35] text-balance">
            Lia-os todos numa ânsia que era quase febre. Os livros lhe traziam
            notícias daquele mundo que ele desejava percorrer.
          </blockquote>
          <figcaption className="mt-4 text-[14px]">
            Jorge Amado, <cite>Capitães da Areia</cite>
          </figcaption>
        </figure>
      </div>

      <div className="relative mt-auto ml-[36%] pt-10 pb-30">
        <button
          type="button"
          aria-label="Mostrar outros livros"
          onClick={() => setPicked(shuffle(books).slice(0, 3))}
          className="w-full flex items-end gap-3 pl-4 cursor-pointer"
        >
          {picked.map((b, i) => (
            <span
              key={b.id}
              className={`block shrink-0 animate-[pileIn_0.5s_ease-out_backwards] ${SLOTS[i]}`}
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <BookCover
                book={b}
                size="lg"
                sizes="170px"
                loading="eager"
                style={{ width: "100%", aspectRatio: "2/3" }}
              />
            </span>
          ))}
        </button>
        <div className="relative h-3.5 bg-[#b98b45]">
          {POSTS.map((left) => (
            <span
              key={left}
              className="absolute top-full w-4 h-28 bg-[#8a6833]"
              style={{ left }}
            />
          ))}
        </div>
      </div>
      <Sea boat="text-[#343600] left-[5%]" />
    </aside>
  );
}
