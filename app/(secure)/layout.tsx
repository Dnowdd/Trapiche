import { Suspense } from "react";
import Footer from "@/components/layout/footer";
import SiteHeader from "@/components/layout/site-header";
import { requireSession } from "@/lib/session";
import React from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

async function SessionGate({ children }: { children: React.ReactNode }) {
  await requireSession();
  return children;
}

const SecureLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      <SiteHeader />
      <main id="conteudo" tabIndex={-1} className="flex-1 outline-none">
        <Suspense>
          <SessionGate>{children}</SessionGate>
        </Suspense>
      </main>
      <Footer />
    </>
  );
};

export default SecureLayout;
