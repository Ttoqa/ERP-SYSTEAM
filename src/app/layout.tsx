import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "نظام NMU ERP الموحّد | جامعة المنصورة الجديدة",
  description:
    "منظومة تخطيط موارد جامعة المنصورة الجديدة — الموارد البشرية والرواتب، المخازن والعُهد والمشتريات، والمحاسبة والضرائب المصرية.",
};

export const viewport: Viewport = {
  themeColor: "#931A23",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-nmu-canvas text-nmu-body">
        {children}
      </body>
    </html>
  );
}
