import { createSign } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";
import { db } from "./db";

export interface Push {
  userId: string;
  title: string;
  body: string;
  tag: string;
  data: Record<string, string>;
}

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TIMEOUT_MS = 10_000;
const PARALLEL = 20;

export const pushEnabled = () => Boolean(process.env.FIREBASE_SERVICE_ACCOUNT);

const serviceAccount = () =>
  JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT!) as ServiceAccount;

let access: { token: string; expiresAt: number } | null = null;

async function accessToken({ client_email, private_key }: ServiceAccount) {
  if (access && access.expiresAt > Date.now()) return access.token;
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(private_key, "base64url");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Google sign-in answered ${res.status}`);
  const { access_token, expires_in } = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };
  access = {
    token: access_token,
    expiresAt: Date.now() + (expires_in - 300) * 1000,
  };
  return access_token;
}

function report(err: unknown) {
  console.error("[push]", err);
  Sentry.captureException(err);
}

export async function sendPushes(pushes: Push[]) {
  if (!pushEnabled() || !pushes.length) return;
  const devices = await db.pushDevice.findMany({
    where: {
      session: {
        userId: { in: pushes.map((p) => p.userId) },
        expiresAt: { gt: new Date() },
        user: { suspendedAt: null },
      },
    },
    select: { fid: true, session: { select: { userId: true } } },
  });
  if (!devices.length) return;

  const account = serviceAccount();
  const bearer = await accessToken(account);
  const gone: string[] = [];
  const deliver = async (fid: string, p: Push) => {
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bearer}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            fid,
            notification: { title: p.title, body: p.body },
            data: p.data,
            android: {
              priority: "HIGH",
              notification: { channel_id: "notices", tag: p.tag },
            },
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (res.status === 404) gone.push(fid);
    else if (!res.ok) throw new Error(`FCM answered ${res.status}`);
  };

  const jobs = devices.flatMap((d) =>
    pushes
      .filter((p) => p.userId === d.session.userId)
      .map((p) => () => deliver(d.fid, p)),
  );
  for (let i = 0; i < jobs.length; i += PARALLEL) {
    const results = await Promise.allSettled(
      jobs.slice(i, i + PARALLEL).map((run) => run()),
    );
    for (const r of results) if (r.status === "rejected") report(r.reason);
  }
  if (gone.length)
    await db.pushDevice.deleteMany({ where: { fid: { in: gone } } });
}

export function queuePushes(load: () => Promise<Push[]>) {
  if (!pushEnabled()) return;
  after(async () => {
    try {
      await sendPushes(await load());
    } catch (err) {
      report(err);
    }
  });
}

export async function registerDevice(fid: string, sessionId: string) {
  await db.$transaction([
    db.pushDevice.deleteMany({ where: { OR: [{ fid }, { sessionId }] } }),
    db.pushDevice.create({ data: { fid, sessionId } }),
  ]);
}

export async function forgetDevice(sessionId: string) {
  await db.pushDevice.deleteMany({ where: { sessionId } });
}
