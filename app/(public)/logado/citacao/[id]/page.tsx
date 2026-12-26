import { PLACEHOLDER } from "@/lib/queries/listed";

export { default, generateMetadata } from "@/app/(visitor)/citacao/[id]/page";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER }];
}
