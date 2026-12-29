import Avatar from "@/components/shared/avatar";
import ReportButton from "@/components/moderation/report-button";
import UnblockButton from "./unblock-button";

export default function BlockedProfile({
  user: u,
}: {
  user: { id: string; name: string; handle: string; image: string | null };
}) {
  return (
    <section className="px-4 sm:px-8 py-16 md:py-24 flex flex-col items-center text-center">
      <Avatar name={u.name} image={u.image} size={104} className="grayscale" />
      <h1 className="m-0 mt-6 text-[28px] sm:text-[32px] font-extrabold tracking-[-0.03em] text-(--ink) leading-[1.05]">
        Você bloqueou {u.name}
      </h1>
      <p className="m-0 mt-3 max-w-105 text-[16px] leading-[1.55] text-(--ink-3)">
        Você e @{u.handle} não veem o que o outro publica no Trapiche. A pessoa
        não foi avisada.
      </p>
      <UnblockButton id={u.id} handle={u.handle} className="mt-7" />
      <ReportButton
        target={{ profileId: u.id }}
        loggedIn
        className="mt-5 text-[13px] text-(--ink-4) cursor-pointer hover:text-(--ink-2) hover:underline"
      >
        Denunciar perfil
      </ReportButton>
    </section>
  );
}
