import type { Metadata } from "next";
import "./globals.css";
import { databaseMissing } from "@/lib/db";

export const metadata: Metadata = {
  title: "Event Menu Selections",
  description: "Collect guest menu selections and apply them to Tripleseat event menus.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        <main className="mx-auto max-w-3xl px-4 py-10">
          {databaseMissing() ? (
            <div className="card space-y-2">
              <h1 className="text-lg font-semibold">Database not configured</h1>
              <p className="text-sm text-stone-600">
                Set <code>TURSO_DATABASE_URL</code> and <code>TURSO_AUTH_TOKEN</code> in Vercel (Settings → Environment
                Variables, for Production and Preview), then redeploy.
              </p>
            </div>
          ) : (
            children
          )}
        </main>
      </body>
    </html>
  );
}
