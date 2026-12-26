import type { ReactNode } from "react";
import Footer from "@/components/layout/footer";
import { VisitorHeader } from "@/components/layout/header-frame";

export default function VisitorLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <VisitorHeader />
      <main id="conteudo" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
    </>
  );
}
