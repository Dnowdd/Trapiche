import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { assistantEnabled } from "@/lib/assistant/config";
import Header from "./header";
import { HeaderPlaceholder, VisitorHeader } from "./header-frame";

async function SessionHeader() {
  const u = (await getSession())?.user;
  if (!u) return <VisitorHeader />;
  return (
    <Header
      assistant={assistantEnabled()}
      user={{
        name: u.name,
        email: u.email,
        handle: u.handle,
        image: u.image,
        isAdmin: u.isAdmin,
      }}
    />
  );
}

export default function SiteHeader() {
  return (
    <Suspense fallback={<HeaderPlaceholder />}>
      <SessionHeader />
    </Suspense>
  );
}
