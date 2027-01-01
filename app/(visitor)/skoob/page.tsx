import { loginHref } from "@/lib/links";
import SkoobView from "@/app/(public)/_components/skoob-page";

export { skoobMetadata as metadata } from "@/app/(public)/_components/skoob-page";

export default function SkoobPage() {
  return <SkoobView importHref={loginHref("/importar", "register")} />;
}
