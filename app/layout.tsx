import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "AI Investment Research Agent",
  description: "Live, multi-source company research powered by LangGraph and Gemini.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
