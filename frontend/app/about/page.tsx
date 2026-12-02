import type { Metadata } from "next";
import AboutPage from "@/components/about/AboutPage";
import { ABOUT } from "@/lib/legal/about";

const first = ABOUT[0].blocks[0];
const description = first && first.t === "p" ? first.text : undefined;

export const metadata: Metadata = {
  title: "About",
  description,
  alternates: { canonical: "/about" },
};

export default function Page() {
  return <AboutPage />;
}
