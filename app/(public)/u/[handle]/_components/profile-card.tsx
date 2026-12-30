"use client";

import { useState } from "react";
import Link from "next/link";
import { shareLink } from "@/components/reading/share";
import ZoomableAvatar from "@/components/shared/zoomable-avatar";
import type { ProfileData } from "@/lib/queries/profile";
import EditProfileModal from "./edit-profile-modal";
import AvatarEditor from "./avatar-editor";
import BlockButton from "@/components/moderation/block-button";
import ReportButton from "@/components/moderation/report-button";
import Medal from "@/components/challenges/medal";
import { TIER_LABEL } from "@/lib/challenges";
import { VISIBILITY_LABEL } from "@/lib/privacy";
import {
  ringOf,
  TrophyCollection,
  TrophyStat,
  type WonTrophy,
} from "./profile-trophies";

const avatarCls = "max-sm:size-20! max-sm:text-[28px]!";

const btn =
  "h-9 inline-flex items-center gap-2 text-[13px] font-medium px-3.5 rounded-full cursor-pointer transition-colors duration-150";

export default function ProfileCard({
  profile,
  trophies,
  autoEdit,
  preview = false,
}: {
  profile: ProfileData;
  trophies: WonTrophy[];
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

  return (
    <section
      className="relative pt-8 md:pt-11 px-4 sm:px-8 lg:px-15 pb-7 md:pb-8"
      data-screen-label="01 Perfil"
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-28 md:h-32 bg-linear-to-b from-(--yellow-soft) to-transparent pointer-events-none"
      />
      <div className="relative flex flex-col md:flex-row md:items-end gap-6 md:gap-10 justify-between">
        <div className="flex gap-5 sm:gap-7 items-start sm:items-center min-w-0">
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
              <h1 className="m-0 min-w-0 text-[28px] sm:text-[40px] font-extrabold tracking-[-0.03em] text-(--ink) leading-[1.02] wrap-break-word">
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
            <div className="mt-2 tabular-nums text-[14px] text-(--ink-3) flex gap-x-4 gap-y-1 items-center flex-wrap">
              <span className="text-(--ink-2) font-semibold">@{u.handle}</span>
              {u.city && <span>{u.city}</span>}
              <span>no Trapiche desde {u.joined}</span>
              {owner && profile.privacy && (
                <button
                  type="button"
                  onClick={() => setEditing("privacidade")}
                  className="ml-1 inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-[rgba(var(--ink-rgb),0.07)] text-(--ink-3) hover:bg-(--yellow-soft) hover:text-(--ink-2) cursor-pointer tracking-[0.04em] normal-case"
                >
                  <VisibilityIcon visibility={profile.visibility} />
                  {VISIBILITY_LABEL[profile.visibility]}
                </button>
              )}
            </div>
            {u.bio ? (
              <p className="m-0 mt-3 text-[14px] text-(--ink-3) leading-[1.55] max-w-130 whitespace-pre-line">
                {u.bio}
              </p>
            ) : (
              owner && (
                <button
                  type="button"
                  onClick={() => setEditing("perfil")}
                  className="mt-3 text-[14px] text-(--ink-4) hover:text-(--ink-2) cursor-pointer border-b border-dashed border-(--ink-5) pb-px"
                >
                  + Escrever uma bio
                </button>
              )
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {owner && (
            <button
              className={`${btn} bg-(--ink-2) text-(--cream) hover:bg-(--ink)`}
              onClick={() => setEditing("perfil")}
            >
              Editar perfil
            </button>
          )}
          {owner && (
            <Link
              prefetch={false}
              href={`/u/${u.handle}?visitante=1`}
              className={`${btn} border border-[rgba(var(--ink-rgb),0.2)] text-(--ink-2) hover:bg-(--yellow-soft)`}
            >
              Ver como visitante
            </Link>
          )}
          {profile.access.sections.diary && (
            <Link
              prefetch={false}
              href={`/u/${u.handle}/retrospectiva`}
              className={`${btn} border border-[rgba(var(--ink-rgb),0.2)] text-(--ink-2) hover:bg-(--yellow-soft)`}
            >
              Retrospectiva
            </Link>
          )}
          <button
            type="button"
            aria-label="Compartilhar perfil"
            className={`${btn} px-2.5 border border-[rgba(var(--ink-rgb),0.2)] text-(--ink-2) hover:bg-(--yellow-soft)`}
            onClick={() => shareLink(`/u/${u.handle}`, `${u.name} no Trapiche`)}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
              <path d="M16 6l-4-4-4 4" />
              <path d="M12 2v13" />
            </svg>
          </button>
          {!owner && !preview && (
            <>
              <ReportButton
                target={{ profileId: u.id }}
                loggedIn={profile.loggedIn}
                className={`${btn} px-2! text-(--ink-4) hover:text-(--ink-2) hover:underline`}
              >
                Denunciar
              </ReportButton>
              <BlockButton
                person={u}
                loggedIn={profile.loggedIn}
                className={`${btn} px-2! text-(--ink-4) hover:text-(--ink-2) hover:underline`}
              />
            </>
          )}
        </div>
      </div>

      <div className="relative mt-8 flex flex-wrap justify-between sm:justify-start gap-x-3 sm:gap-x-12 gap-y-4">
        {profile.stats.map((s) => {
          const body = (
            <>
              <div className="font-display text-[28px] sm:text-[40px] font-extrabold tracking-[-0.03em] text-(--ink) leading-none">
                {s.value}
              </div>
              <div className="mt-1 text-[14px] text-(--ink-3)">{s.label}</div>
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
          <TrophyStat trophies={trophies} onOpen={() => setCollection(true)} />
        )}
      </div>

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
