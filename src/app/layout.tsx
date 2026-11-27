import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Event Menu Selections",
  description: "Collect guest menu selections and apply them to Tripleseat event menus.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>
      </body>
    </html>
  );
}
