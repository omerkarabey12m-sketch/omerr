import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "20 TL Karakter Tahmin Oyunu",
  description: "Arkadaşlarınla gerçek zamanlı karakter tahmin oyunu",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
