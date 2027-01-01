import Footer from "@/components/layout/footer";
import { VisitorHeader } from "@/components/layout/header-frame";
import NotFoundContent from "@/components/shared/not-found-content";

export default function NotFound() {
  return (
    <>
      <VisitorHeader />
      <main id="conteudo" tabIndex={-1} className="flex-1 outline-none">
        <NotFoundContent />
      </main>
      <Footer />
    </>
  );
}
