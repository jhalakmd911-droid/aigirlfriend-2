import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Girlfriend - Super AI Companion",
  description:
    "Four independent virtual AI companions (Lily, Emma, Jan, Maya) with isolated memory, voice controls, offline mode, business ledger, and installable PWA support.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "AI GF",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icon-192x192.png", sizes: "192x192", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#ff2d95",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn">
      <body
        style={{
          background: "#140833",
          color: "#f5f3ff",
          minHeight: "100dvh",
          margin: 0,
          padding: 0,
        }}
      >
        {children}
      </body>
    </html>
  );
}
