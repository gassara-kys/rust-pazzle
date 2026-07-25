import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";

const title = "HEX DRIFT — ころころ六角パズル";
const description = "ころころ転がる六角タイルを順番に逃がす、かわいいブラウザパズル。";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
  const origin = host ? `${protocol}://${host}` : "http://localhost:3000";
  const previewImage = new URL("/og.png", origin).toString();

  return {
    title,
    description,
    openGraph: {
      type: "website",
      title,
      description,
      images: [{ url: previewImage, width: 1536, height: 1024 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [previewImage],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#fff7e8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>
        <div className="sky-shape sky-shape-one" aria-hidden="true" />
        <div className="sky-shape sky-shape-two" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
