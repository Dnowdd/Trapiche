import { PLACEHOLDER } from "@/lib/queries/listed";

export {
  default,
  generateMetadata,
} from "@/app/(visitor)/publisher/[name]/page";

export function generateStaticParams() {
  return [{ name: PLACEHOLDER }];
}
