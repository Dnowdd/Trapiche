import type { Tier, TrophyId } from "./challenges";
import { fmtJoined } from "./dates";

// To close it, set the date it ends: who joined before keeps the trophy.
const CLOSED_AT: Date | null = null;

export const FOUNDER = {
  id: "founder",
  title: "Desde o início",
  trophy: "pier" satisfies TrophyId,
  tier: "gold" satisfies Tier,
} as const;

export const isFounder = (joinedAt: Date, closedAt: Date | null = CLOSED_AT) =>
  closedAt === null || joinedAt < closedAt;

export const founderSince = (joinedAt: Date) =>
  isFounder(joinedAt) ? `desde ${fmtJoined(joinedAt)}` : null;
