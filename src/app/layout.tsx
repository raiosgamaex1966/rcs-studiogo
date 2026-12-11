import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "@/components/PwaRegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const APP_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://rcs-studiogo.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: "RCS StudioGo — Teleprompter & Estúdio de Gravação",
  description:
    "Grave vídeos profissionais olhando para a câmera no celular ou PC. Formatos 9:16, 16:9 ou os dois juntos, com rolagem por voz.",
  manifest: "/manifest.json",
  openGraph: {
    title: "RCS StudioGo — Teleprompter & Estúdio de Gravação",
    description:
      "Grave vídeos profissionais olhando para a câmera no celular ou PC. Formatos 9:16, 16:9 ou os dois juntos, com rolagem por voz.",
    url: APP_URL,
    siteName: "RCS StudioGo",
    locale: "pt_BR",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "RCS StudioGo — Estúdio de Gravação e Teleprompter",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "RCS StudioGo — Teleprompter & Estúdio de Gravação",
    description:
      "Grave vídeos profissionais olhando para a câmera no celular ou PC. Formatos 9:16, 16:9 e rolagem por voz.",
    images: ["/og-image.jpg"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "RCS StudioGo",
  },
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "64x64", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0b0d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full bg-[#0b0b0d] text-[#f5f5f7] font-sans">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
