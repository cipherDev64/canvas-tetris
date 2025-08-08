import "./globals.css";

export const metadata = {
  title: "Canvas Tetris",
  description: "Play Tetris in your browser (Next.js + Canvas)",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
