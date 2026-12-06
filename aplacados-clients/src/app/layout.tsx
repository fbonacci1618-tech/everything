import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Coque } from "@/components/Coque";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "APLACADOS CLIENTS",
  description: "Gestion de la relation client APLACADOS",
  applicationName: "APLACADOS CLIENTS",
  manifest: `${base}/manifest.webmanifest`,
  appleWebApp: { capable: true, title: "Aplacados", statusBarStyle: "default" },
  icons: { icon: `${base}/icon-192.png`, apple: `${base}/apple-touch-icon.png` },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#E9EEF0",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" style={{ ["--photo" as string]: `url(${base}/fond.jpg)` }}>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("aplacados-theme")||"auto";if(t==="sombre"||(t==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("sombre")}catch(e){}` }} />
      </head>
      <body><Coque>{children}</Coque></body>
    </html>
  );
}
