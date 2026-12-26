"use server";

import { redirect } from "next/navigation";
import { unsubscribe } from "@/lib/unsubscribe-reader";

export async function confirmUnsubscribe(query: string) {
  const kind = await unsubscribe(new URLSearchParams(String(query)));
  redirect(`/emails/cancelado?tipo=${kind ?? "invalido"}`);
}
