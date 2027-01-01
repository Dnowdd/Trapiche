import ThemeView, {
  themeMetadata,
  themeParams,
} from "@/app/(public)/_components/theme-page";

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = themeParams;

export async function generateMetadata({ params }: Props) {
  return themeMetadata((await params).slug);
}

export default async function ThemePage({ params }: Props) {
  return <ThemeView slug={(await params).slug} loggedIn={false} />;
}
