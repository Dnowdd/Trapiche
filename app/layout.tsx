import { Suspense } from "react";
import { cn } from "@/lib/utils";
import type { Metadata, Viewport } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import { Bricolage_Grotesque, Libre_Franklin } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/shared/toast";
import { CoverMemory } from "@/components/shared/clicked-cover";
import SkipLink from "@/components/shared/skip-link";
import NavigationProgress from "@/components/layout/navigation-progress";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-title",
});
const franklin = Libre_Franklin({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "Trapiche — seu diário de leituras",
    template: "%s · Trapiche",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "diário de leitura",
    "livros",
    "resenhas de livros",
    "estante virtual",
    "meta de leitura",
    "citações de livros",
    "listas de livros",
    "alternativa ao Skoob",
    "alternativa ao Goodreads",
  ],
  category: "books",
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "pt_BR",
    title: "Trapiche — seu diário de leituras",
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "Trapiche — seu diário de leituras",
    description: SITE_DESCRIPTION,
  },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffe767" },
    { media: "(prefers-color-scheme: dark)", color: "#43281b" },
  ],
  colorScheme: "light dark",
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("trapiche-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-br"
      suppressHydrationWarning
      className={cn(
        "antialiased",
        "font-sans",
        bricolage.variable,
        franklin.variable,
      )}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col bg-(--yellow) text-(--ink-2) min-w-360 has-[[data-responsive]]:min-w-0 [text-rendering:optimizeLegibility]">
        <SkipLink />
        <Suspense>
          <NavigationProgress />
        </Suspense>
        {children}
        <CoverMemory />
        <Toaster />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
