import type { Metadata } from "next";
import Landing from "@/app/(public)/_components/landing";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function Home() {
  return <Landing />;
}
