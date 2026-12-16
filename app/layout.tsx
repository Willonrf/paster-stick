import type { Metadata } from "next";
import { Space_Grotesk, Plus_Jakarta_Sans } from "next/font/google";
import { siteUrl } from "@/shared/site";
import "./globals.css";

const heading = Space_Grotesk({
  subsets: ["latin"],
  weight: "700",
  variable: "--font-heading",
});
const body = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-body",
});

const description =
  "Adesivos de vinil fosco, brilho e holográfico com arte de artistas independentes. Na era da IA, o que é humano vale ainda mais.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: "Paster Stick | Adesivos de artistas independentes",
  description,
  applicationName: "Paster Stick",
  openGraph: {
    siteName: "Paster Stick",
    locale: "pt_BR",
    type: "website",
    description,
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${heading.variable} ${body.variable}`}>
      <body>
        <a className="skip-link" href="#conteudo">
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
