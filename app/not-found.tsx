import Footer from "@/components/layout/footer";
import { HeaderPlaceholder } from "@/components/layout/header-frame";
import NotFoundContent from "@/components/shared/not-found-content";

export default function NotFound() {
  return (
    <>
      <HeaderPlaceholder />
      <main id="conteudo" tabIndex={-1} className="flex-1 outline-none">
        <NotFoundContent />
      </main>
      <Footer />
    </>
  );
}
