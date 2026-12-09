import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/unbounded";
import "./globals.css";
import "katex/dist/katex.min.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getSections } from "@/content/catalog";
import { getCurrentPrincipal } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "AREFEVPRO — персональный технологический портал", template: "%s · AREFEVPRO" },
  description: "Персональный портал Олега Арефьева о путешествиях, роботах, FPV-дронах, AI и личных проектах.",
  openGraph: { siteName: "AREFEVPRO", locale: "ru_RU", type: "website" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [sections, principal] = await Promise.all([getSections(), getCurrentPrincipal()]);

  return (
    <html lang="ru" data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main">К содержанию</a>
        <SiteHeader sections={sections} role={principal?.role ?? null} />
        <main id="main" tabIndex={-1}>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
