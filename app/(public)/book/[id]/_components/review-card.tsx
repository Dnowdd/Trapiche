"use client";

import Avatar from "@/components/shared/avatar";
import { loginHref } from "@/lib/links";
import Stars from "@/components/shared/stars";
import { Heart, MessageCircle } from "lucide-react";
import { useOptimistic, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Button, TextArea } from "@/components/shared/form";
import { toast } from "@/components/shared/toast";
import { useAction } from "@/components/reading/use-action";
import {
  addReviewComment,
  deleteReviewComment,
  getReviewComments,
  toggleReviewLike,
} from "@/lib/actions/reviews";
import type { ReviewItem } from "@/lib/queries/book";
import SpoilerText from "@/components/shared/spoiler-text";
import PersonMenu from "@/components/moderation/person-menu";
import ReportModal from "@/components/moderation/report-modal";

type Comment = Awaited<ReturnType<typeof getReviewComments>>[number];

export default function ReviewCard({
  review: r,
  loggedIn,
}: {
  review: ReviewItem;
  loggedIn: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [reporting, setReporting] = useState<
    { reviewId: string } | { commentId: string } | null
  >(null);
  const like = useAction();
  const [liked, patchLike] = useOptimistic(
    { on: r.liked, count: r.likes },
    (state, on: boolean) => ({
      on,
      count: state.count + (on === state.on ? 0 : on ? 1 : -1),
    }),
  );
  const comment = useAction();

  const load = async () => {
    try {
      setComments(await getReviewComments(r.id));
    } catch {
      setOpen(comments !== null);
      toast("Não deu para carregar os comentários. Tente de novo.");
    }
  };

  const toggleComments = () => {
    setOpen(!open);
    if (!open && comments === null) load();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    comment.run(
      () => addReviewComment(r.id, text),
      async () => {
        setText("");
        await load();
      },
    );
  };

  const report = (target: { reviewId: string } | { commentId: string }) =>
    loggedIn ? setReporting(target) : router.push(loginHref());

  const remove = (id: string) =>
    comment.run(() => deleteReviewComment(id), load, toast);

  return (
    <article className="pt-4 pb-5 border-b border-[rgba(var(--ink-rgb),0.12)] last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
        <Link prefetch={false} href={`/u/${r.handle}`} className="shrink-0">
          <Avatar
            name={r.user}
            image={r.image}
            size={36}
            className="border-(--ink-3)"
          />
        </Link>
        <div className="flex-1 min-w-0">
          <Link
            prefetch={false}
            href={`/u/${r.handle}`}
            className="text-[14px] font-semibold text-(--ink-2) hover:underline"
          >
            {r.user}
          </Link>
          <div className="text-[12px] text-(--ink-4) tabular-nums ">
            @{r.handle}
          </div>
        </div>
        <div className="text-[16px] text-(--ink-2) tracking-[-1px]">
          <Stars value={r.stars} />
        </div>
        <div className="tabular-nums text-[12px] text-(--ink-4) ">
          {r.date}
          {r.edition && `, sobre a edição ${r.edition}`}
        </div>
      </div>
      <SpoilerText
        spoiler={r.spoiler}
        className="max-w-[68ch] text-[16px] leading-[1.6] text-(--ink-2) text-pretty m-0 mb-3.5 whitespace-pre-line"
      >
        {r.text}
      </SpoilerText>
      <div className="flex items-center gap-4.5 tabular-nums text-[12px] text-(--ink-4) [&_strong]:text-(--ink-2)">
        <button
          type="button"
          aria-pressed={liked.on}
          aria-label={`Curtir resenha, ${liked.count} ${liked.count === 1 ? "curtida" : "curtidas"}`}
          disabled={like.pending || r.mine}
          title={r.mine ? "Sua resenha" : liked.on ? "Descurtir" : "Curtir"}
          onClick={() =>
            loggedIn
              ? like.run(
                  () => {
                    patchLike(!liked.on);
                    return toggleReviewLike(r.id);
                  },
                  undefined,
                  toast,
                )
              : router.push(loginHref())
          }
          className="inline-flex items-center gap-1 cursor-pointer hover:text-(--ink-2) aria-pressed:text-(--ink) disabled:cursor-default"
        >
          <Heart
            className="w-4 h-4 in-aria-pressed:animate-[pop_0.35s_ease-out]"
            fill={liked.on ? "currentColor" : "none"}
          />{" "}
          {liked.count > 0 && <strong>{liked.count}</strong>}
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`Comentários (${r.comments})`}
          onClick={toggleComments}
          className="inline-flex items-center gap-1 cursor-pointer hover:text-(--ink-2)"
        >
          <MessageCircle className="w-4 h-4" />{" "}
          {r.comments > 0 && <strong>{r.comments}</strong>}
        </button>
        {r.days != null && (
          <span className="ml-auto">
            lido em {r.days} {r.days === 1 ? "dia" : "dias"}
          </span>
        )}
        {!r.mine && (
          <PersonMenu
            person={{ id: r.userId, handle: r.handle }}
            loggedIn={loggedIn}
            label={`Opções da resenha de ${r.user}`}
            reportLabel="Denunciar resenha"
            onReport={() => report({ reviewId: r.id })}
            className={r.days != null ? "-my-1.5" : "-my-1.5 ml-auto"}
          />
        )}
      </div>

      {open && (
        <div className="mt-4 pt-4 border-t border-(--rule)">
          {comments === null ? (
            <div className="text-[13px] text-(--ink-4)">Carregando…</div>
          ) : comments.length === 0 ? (
            <div className="text-[13px] text-(--ink-4) mb-3">
              Nenhum comentário ainda.
            </div>
          ) : (
            <ul className="m-0 p-0 list-none flex flex-col gap-3 mb-4">
              {comments.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Link
                    prefetch={false}
                    href={`/u/${c.handle}`}
                    className="shrink-0"
                  >
                    <Avatar
                      name={c.user}
                      image={c.image}
                      size={28}
                      className="border border-(--ink-3)"
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] text-(--ink-4)">
                      <Link
                        prefetch={false}
                        href={`/u/${c.handle}`}
                        className="font-semibold text-(--ink-2) hover:underline"
                      >
                        {c.user}
                      </Link>
                      , {c.date}
                      {c.canDelete && (
                        <button
                          type="button"
                          onClick={() => remove(c.id)}
                          disabled={comment.pending}
                          className="ml-2 text-(--ink-4) underline underline-offset-2 cursor-pointer hover:text-(--ink-2)"
                        >
                          apagar
                        </button>
                      )}
                    </div>
                    <p className="m-0 mt-0.5 text-[14px] text-(--ink-3) leading-normal whitespace-pre-line">
                      {c.text}
                    </p>
                  </div>
                  {!c.mine && loggedIn && (
                    <PersonMenu
                      person={{ id: c.userId, handle: c.handle }}
                      loggedIn={loggedIn}
                      label={`Opções do comentário de ${c.user}`}
                      reportLabel="Denunciar comentário"
                      onReport={() => report({ commentId: c.id })}
                      onBlocked={load}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          {loggedIn ? (
            <form onSubmit={submit} className="flex flex-col gap-2">
              {comment.error && (
                <div className="text-[13px] text-red-700">{comment.error}</div>
              )}
              <TextArea
                value={text}
                maxLength={1000}
                placeholder="Escreva um comentário…"
                className="min-h-16 text-[14px]"
                onChange={(e) => setText(e.target.value)}
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  className="h-9"
                  loading={comment.pending}
                  disabled={!text.trim()}
                >
                  Comentar
                </Button>
              </div>
            </form>
          ) : (
            <Link
              prefetch={false}
              href={loginHref(pathname)}
              className="text-[13px] text-(--ink-3) border-b border-(--ink-4)"
            >
              Entre para comentar
            </Link>
          )}
        </div>
      )}
      {reporting && (
        <ReportModal
          open
          onOpenChange={(o) => !o && setReporting(null)}
          target={reporting}
        />
      )}
    </article>
  );
}
