import ChallengesBoard from "@/components/challenges/challenges-board";
import { founderSince } from "@/lib/founder";
import { getChallenges } from "@/lib/queries/challenges";
import { getUserTags } from "@/lib/queries/tags";
import { getSession } from "@/lib/session";
import ChallengesVisitor from "../../_components/challenges-visitor";

export { challengesMetadata as metadata } from "../../_components/challenges-visitor";

export default async function ChallengesPage({
  searchParams,
}: {
  searchParams: Promise<{ comecar?: string | string[] }>;
}) {
  const [session, { comecar }] = await Promise.all([
    getSession(),
    searchParams,
  ]);
  if (!session) return <ChallengesVisitor />;
  const { user } = session;
  const [challenges, tags] = await Promise.all([
    getChallenges(user.id),
    getUserTags(user.id, true),
  ]);
  return (
    <div
      data-responsive
      className="bg-(--cream) rounded-[22px] md:rounded-[30px] border-8 md:border-15 border-(--yellow) mx-2 md:mx-3.75 overflow-hidden"
    >
      <div className="max-w-290 mx-auto pt-4 md:pt-8 px-3 sm:px-8 pb-12 md:pb-15">
        <ChallengesBoard
          items={challenges}
          tags={tags.map(({ id, name }) => ({ id, name }))}
          founder={founderSince(new Date(user.createdAt))}
          starting={typeof comecar === "string" ? comecar : undefined}
        />
      </div>
    </div>
  );
}
