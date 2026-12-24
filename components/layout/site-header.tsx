import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { assistantEnabled } from "@/lib/assistant/config";
import Header, { HeaderPlaceholder } from "./header";

async function SessionHeader() {
  const session = await getSession();
  const u = session?.user;
  return (
    <Header
      assistant={assistantEnabled()}
      initialUser={
        u
          ? {
              name: u.name,
              email: u.email,
              handle: u.handle,
              image: u.image,
              isAdmin: u.isAdmin,
            }
          : null
      }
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
