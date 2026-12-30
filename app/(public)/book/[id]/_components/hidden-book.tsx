"use client";

import { useRouter } from "next/navigation";
import HideBookToggle from "@/components/admin/hide-book-toggle";
import { useAction } from "@/components/reading/use-action";
import BookCover from "@/components/shared/book-cover";
import { Button } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useConfirm } from "@/components/shared/use-confirm";
import { setShelfStatus } from "@/lib/actions/shelf";
import type { HiddenBookData } from "@/lib/queries/book-page";

export default function HiddenBook({ book }: { book: HiddenBookData }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const { confirm, confirmDialog } = useConfirm();

  const remove = async () => {
    const sure = await confirm({
      title: "Remover da estante?",
      description:
        "As datas, o histórico de leitura e a nota deste livro serão apagados. Se você escreveu uma resenha, ela continua com a nota.",
      confirmLabel: "Remover da estante",
    });
    if (!sure) return;
    run(
      () => setShelfStatus(book.id, null),
      () => {
        toast("Livro removido da sua estante.");
        if (!book.admin) router.push("/");
      },
      toast,
    );
  };

  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <div className="py-10 md:py-15 px-4 sm:px-8 lg:px-18.75 flex flex-col sm:flex-row gap-6 md:gap-10 items-start">
        <BookCover
          book={book.cover}
          size="md"
          sizes="140px"
          style={{ width: 140, height: 210, flexShrink: 0 }}
        />
        <div className="min-w-0 max-w-140">
          <h1 className="m-0 text-[28px] md:text-[40px] font-extrabold tracking-[-0.025em] leading-[1.05] text-(--ink) text-balance wrap-anywhere">
            {book.cover.title}
          </h1>
          {book.admin && (
            <p className="m-0 mt-2 text-[14px] text-(--ink-3) wrap-anywhere">
              {[book.cover.author, book.isbn].filter(Boolean).join(", ")}
            </p>
          )}
          <p className="m-0 mt-4 text-[15px] leading-[1.6] text-(--ink-2)">
            {book.admin
              ? "Este livro está oculto. Os leitores não conseguem abrir a página, nem encontrar o livro na busca, nas listas ou na home."
              : "A equipe do Trapiche tirou este livro do ar. Ele continua na sua estante até você remover, e suas datas de leitura não mudam."}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {book.admin && (
              <HideBookToggle
                bookId={book.id}
                title={book.cover.title}
                hidden
                className="h-10"
              />
            )}
            {book.onShelf && (
              <Button
                variant="ghost"
                className="h-10"
                loading={pending}
                onClick={remove}
              >
                Remover da estante
              </Button>
            )}
          </div>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
