import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "持分の検算（mochibun-calc）",
  description: "不動産の共有持分を登記の表記のまま入力して検算するツール。",
};

const themeInitScript = `
(function () {
  try {
    var stored = localStorage.getItem("mochibun-calc-theme");
    if (stored === "light" || stored === "dark") {
      document.documentElement.setAttribute("data-theme", stored);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
