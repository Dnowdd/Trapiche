import { db } from "./db";
import { verifyUnsubscribe, type EmailKind } from "./unsubscribe";

const FIELD: Record<EmailKind, "monthlyDigest" | "inactivityReminder"> = {
  digest: "monthlyDigest",
  reminder: "inactivityReminder",
};

export async function unsubscribe(params: URLSearchParams) {
  const target = verifyUnsubscribe(params);
  if (!target) return null;
  await db.user.updateMany({
    where: { id: target.userId },
    data: { [FIELD[target.kind]]: false },
  });
  return target.kind;
}
