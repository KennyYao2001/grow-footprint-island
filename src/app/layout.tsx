import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "足迹成长岛 · GROW Footprint Island",
  description: "2.5D 成长岛风格的个人旅行足迹与摄影记录",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
