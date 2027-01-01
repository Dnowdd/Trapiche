import type { CSSProperties } from "react";
import Link from "next/link";
import Avatar from "@/components/shared/avatar";
import BookCover from "@/components/shared/book-cover";
import type { ListCardData } from "@/lib/queries/lists";
import { cn } from "@/lib/utils";

const STACK_BASE: CSSProperties = {
  position: "absolute",
  width: 90,
  height: 130,
  bottom: 14,
  borderRadius: 3,
  boxShadow: "0 10px 16px -8px rgba(var(--shadow-rgb),0.45)",
};

const STACK_POSITIONS: CSSProperties[] = [
  {
    ...STACK_BASE,
    left: "26%",
    transform: "translateX(-50%) rotate(-7deg)",
    zIndex: 1,
  },
  { ...STACK_BASE, left: "50%", transform: "translateX(-50%)", zIndex: 3 },
  {
    ...STACK_BASE,
    left: "74%",
    transform: "translateX(-50%) rotate(7deg)",
    zIndex: 2,
  },
];

export default function ListCard({
  list: l,
  className,
}: {
  list: ListCardData;
  className?: string;
}) {
  return (
    <Link
      prefetch={false}
      href={`/lists/${l.id}`}
      className={cn(
        "bg-(--cream-card) border border-[rgba(var(--ink-rgb),0.08)] rounded-[18px] p-4.5 pb-5 flex flex-col gap-3.5 transition-[transform,box-shadow] duration-180 hover:-translate-y-0.5 hover:shadow-[0_1px_0_rgba(var(--shadow-rgb),0.04),0_24px_60px_-28px_rgba(var(--shadow-rgb),0.3)]",
        className,
      )}
    >
      <div className="h-40 relative bg-(--yellow-soft) rounded-[10px] overflow-hidden">
        {l.books.map((b, j) => (
          <BookCover
            key={b.id}
            book={b}
            size="sm"
            sizes="90px"
            style={STACK_POSITIONS[j]}
          />
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <div className="text-[16px] font-bold text-(--ink-2) tracking-[-0.01em] leading-[1.2]">
          {l.title}
        </div>
        <div className="text-[13px] text-(--ink-4)">
          {l.count} {l.count === 1 ? "livro" : "livros"}
          {l.followers > 0 &&
            `, ${l.followers} ${l.followers === 1 ? "seguidor" : "seguidores"}`}
        </div>
        <div className="text-[12px] text-(--ink-4) mt-1 flex items-center gap-1.5">
          <Avatar
            name={l.byName}
            image={l.byImage}
            size={16}
            className="border border-(--ink-3)"
          />
          Por {l.by}
        </div>
      </div>
    </Link>
  );
}
