"use client";

import { useState } from "react";
import Link from "next/link";
import { shareLink } from "@/components/reading/share";
import ZoomableAvatar from "@/components/shared/zoomable-avatar";
import type { ProfileData } from "@/lib/queries/profile";
import EditProfileModal from "./edit-profile-modal";
import AvatarEditor from "./avatar-editor";
import { Eye, Pencil, Share } from "lucide-react";
import Medal from "@/components/challenges/medal";
import CoverSea, { type SeaCover } from "@/components/shared/cover-sea";
import ProfileMenu from "./profile-menu";
import { TIER_LABEL } from "@/lib/challenges";
import { VISIBILITY_LABEL } from "@/lib/privacy";
import {
  ringOf,
  TrophyCollection,
  TrophyStat,
  type WonTrophy,
} from "./profile-trophies";

const avatarCls =
  "max-sm:size-20! max-sm:text-[28px]! ring-4 sm:ring-6 ring-(--cream)";

const btn =
  "h-9 inline-flex items-center justify-center gap-2 text-[13px] font-medium px-3 sm:px-3.5 rounded-full cursor-pointer transition-colors duration-150";
const outline = `${btn} border border-[rgba(var(--ink-rgb),0.2)] text-(--ink-2) hover:bg-(--yellow-soft)`;
const round = `${outline} w-9 max-[374px]:w-8 px-0!`;

export default function ProfileCard({
  profile,
  trophies,
  sea,
  autoEdit,
  preview = false,
}: {
  profile: ProfileData;
  trophies: WonTrophy[];
  sea: SeaCover[];
  autoEdit?: string;
  preview?: boolean;
}) {
  const [editing, setEditing] = useState<
    false | "perfil" | "privacidade" | "emails" | "conta"
  >(
    autoEdit === "privacidade" || autoEdit === "emails" || autoEdit === "conta"
      ? autoEdit
      : autoEdit === "excluir"
        ? "conta"
        : autoEdit
          ? "perfil"
          : false,
  );
  const [deleting, setDeleting] = useState(autoEdit === "excluir");
  const [collection, setCollection] = useState(false);
  const featured = trophies.find((t) => t.featured);
  const u = profile.user;
  const owner = profile.isOwner && !preview;
  const stats = profile.stats.filter((s) => s.value > 0);
  const hasBooks = Object.values(profile.shelf ?? {}).some((n) => n > 0);
  const starting = owner && !hasBooks;

  return (
    <section
      className="relative pt-20 sm:pt-32 px-4 sm:px-8 lg:px-15 pb-4 md:pb-6"
      data-screen-label="01 Perfil"
    >
      <CoverSea
        covers={sea.length ? sea : [{ color: "#0f6476" }]}
        className="h-28 sm:h-44 md:h-44"
      />
      <div className="relative flex flex-col md:flex-row md:items-end gap-4 md:gap-10 justify-between">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 sm:gap-x-7 items-end min-w-0">
          {owner ? (
            <AvatarEditor
              name={u.name}
              image={u.image}
              size={112}
              className={avatarCls}
            />
          ) : (
            <ZoomableAvatar
              name={u.name}
              image={u.image}
              size={112}
              className={avatarCls}
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-3 sm:gap-3.5">
              <h1 className="m-0 min-w-0 text-[26px] sm:text-[40px] font-extrabold tracking-[-0.03em] text-(--ink) leading-[1.02] wrap-break-word">
                {u.name}
              </h1>
              {featured ? (
                <button
                  type="button"
                  title={`${featured.title}, ${TIER_LABEL[featured.tier]}`}
                  aria-label={`Troféu em destaque: ${featured.title}, ${TIER_LABEL[featured.tier]}`}
                  onClick={() => setCollection(true)}
                  className="insignia-solo w-10 sm:w-12 shrink-0 rounded-full cursor-pointer"
                >
                  <Medal trophy={featured.trophy} ring={ringOf(featured)} />
                </button>
              ) : (
                owner &&
                trophies.length > 0 && (
                  <button
                    type="button"
                    title="Destacar um troféu"
                    aria-label="Destacar um troféu"
                    onClick={() => setEditing("perfil")}
                    className="size-9 sm:size-10 shrink-0 rounded-full border-[1.5px] border-dashed border-(--ink-5) text-[18px] leading-none text-(--ink-4) hover:text-(--ink) hover:border-(--ink-3) cursor-pointer"
                  >
                    +
                  </button>
                )
              )}
            </div>
            <div className="mt-1 sm:mt-1.5 flex min-h-6 items-center gap-2.5 text-[14px] leading-tight">
              <span className="min-w-0 truncate font-semibold text-(--ink-2)">
                @{u.handle}
              </span>
              {owner && profile.privacy && (
                <button
                  type="button"
                  onClick={() => setEditing("privacidade")}
                  className="shrink-0 inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-[rgba(var(--ink-rgb),0.07)] text-(--ink-3) hover:bg-(--yellow-soft) hover:text-(--ink-2) cursor-pointer tracking-[0.04em] normal-case"
                >
                  <VisibilityIcon visibility={profile.visibility} />
                  {VISIBILITY_LABEL[profile.visibility]}
                </button>
              )}
            </div>
          </div>
          <div className="max-sm:col-span-2 sm:col-start-2 mt-3">
            <div className="tabular-nums text-[14px] text-(--ink-3) flex gap-x-4 gap-y-1 items-center flex-wrap">
              {u.city && <span>{u.city}</span>}
              <span>
                <span className="max-sm:sr-only">no Trapiche </span>desde{" "}
                {u.joined}
              </span>
            </div>
            {u.bio ? (
              <p className="m-0 mt-2 text-[14px] text-(--ink-3) leading-[1.55] max-w-130 whitespace-pre-line">
                {u.bio}
              </p>
            ) : (
              owner && (
                <button
                  type="button"
                  onClick={() => setEditing("perfil")}
                  className="mt-2 text-[14px] text-(--ink-4) hover:text-(--ink-2) cursor-pointer border-b border-dashed border-(--ink-5) pb-px"
                >
                  + Escrever uma bio
                </button>
              )
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:gap-2 shrink-0">
          {owner && (
            <button
              type="button"
              className={`${btn} bg-(--ink-2) text-(--cream) hover:bg-(--ink)`}
              onClick={() => setEditing("perfil")}
            >
              <Pencil className="size-3.5 max-[374px]:hidden" aria-hidden />
              Editar perfil
            </button>
          )}
          {profile.access.sections.diary && hasBooks && (
            <Link
              prefetch={false}
              href={`/u/${u.handle}/retrospectiva`}
              className={outline}
            >
              Retrospectiva
            </Link>
          )}
          {owner && (
            <Link
              prefetch={false}
              href={`/u/${u.handle}?visitante=1`}
              aria-label="Ver como visitante"
              title="Ver como visitante"
              className={round}
            >
              <Eye className="size-4" aria-hidden />
            </Link>
          )}
          <button
            type="button"
            aria-label="Compartilhar perfil"
            title="Compartilhar perfil"
            className={round}
            onClick={() => shareLink(`/u/${u.handle}`, `${u.name} no Trapiche`)}
          >
            <Share className="size-4" aria-hidden />
          </button>
          {!owner && !preview && (
            <ProfileMenu
              person={{ id: u.id, handle: u.handle }}
              loggedIn={profile.loggedIn}
              className={round}
            />
          )}
        </div>
      </div>

      {starting ? (
        <div className="relative mt-5 sm:mt-7 rounded-[22px] bg-(--yellow-soft) px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="m-0 text-[20px] font-bold leading-tight text-(--ink)">
              Atraque seu primeiro livro
            </h2>
            <p className="m-0 mt-1 max-w-[48ch] text-[14px] leading-normal text-(--ink-3) text-pretty">
              Comece pelo que está na sua cabeceira ou traga a estante inteira
              de outro site.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              prefetch={false}
              href="/search"
              className="cta h-10 px-4 sm:px-4.5 rounded-full text-[14px] font-semibold inline-flex items-center"
            >
              Buscar livro
            </Link>
            <Link
              prefetch={false}
              href="/importar"
              className="h-10 px-4 sm:px-4.5 rounded-full border border-[rgba(var(--ink-rgb),0.25)] text-(--ink-2) text-[14px] font-semibold inline-flex items-center hover:bg-[rgba(var(--ink-rgb),0.05)]"
            >
              Importar estante
            </Link>
          </div>
        </div>
      ) : (
        (stats.length > 0 || trophies.length > 0) && (
          <div className="relative mt-5 sm:mt-7 flex flex-wrap items-start gap-x-6 sm:gap-x-12 gap-y-3.5">
            {stats.map((s) => {
              const body = (
                <>
                  <div className="font-display text-[24px] sm:text-[40px] font-extrabold tracking-[-0.03em] text-(--ink) leading-none">
                    {s.value}
                  </div>
                  <div className="mt-1 text-[14px] leading-tight text-(--ink-3)">
                    {s.label}
                  </div>
                </>
              );
              return s.href ? (
                <Link
                  prefetch={false}
                  href={`/u/${u.handle}?tab=${s.href}${preview ? "&visitante=1" : ""}#secoes`}
                  className="hover:underline underline-offset-4 decoration-(--ink-4)"
                  key={s.label}
                >
                  {body}
                </Link>
              ) : (
                <div key={s.label}>{body}</div>
              );
            })}
            {trophies.length > 0 && (
              <TrophyStat
                trophies={trophies}
                onOpen={() => setCollection(true)}
              />
            )}
          </div>
        )
      )}

      {collection && (
        <TrophyCollection
          trophies={trophies}
          owner={owner}
          name={u.name}
          onClose={() => setCollection(false)}
          onFeature={() => {
            setCollection(false);
            setEditing("perfil");
          }}
        />
      )}
      {editing && profile.privacy && (
        <EditProfileModal
          open
          onOpenChange={(open) => {
            if (open) return;
            setEditing(false);
            setDeleting(false);
          }}
          initialTab={editing}
          deleting={deleting}
          blocked={profile.blocked}
          user={u}
          trophies={trophies}
          privacy={profile.privacy}
          account={profile.account!}
        />
      )}
    </section>
  );
}

export function VisibilityIcon({
  visibility,
}: {
  visibility: ProfileData["visibility"];
}) {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {visibility === "PUBLIC" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </>
      ) : visibility === "MEMBERS" ? (
        <>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" />
        </>
      ) : (
        <>
          <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
          <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
        </>
      )}
    </svg>
  );
}
