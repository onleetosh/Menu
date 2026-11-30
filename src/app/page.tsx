import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";

export default function Home() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">Tripleseat Agent</h1>
          <p className="text-stone-600">Create client menu forms and review submissions from one place.</p>
        </div>
        <LogoutButton />
      </header>

      <nav className="grid gap-4 sm:grid-cols-2" aria-label="Menu tools">
        <Link
          href="/team/create"
          className="card block space-y-3 transition-colors hover:border-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
        >
          <h2 className="text-lg font-semibold">Menu form</h2>
          <p className="text-sm text-stone-600">Build a client forms and share a link to record menu items.</p>
          <span className="block text-sm font-medium underline">Get started →</span>
        </Link>
        <Link
          href="/team/forms"
          className="card block space-y-3 transition-colors hover:border-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
        >
          <h2 className="text-lg font-semibold">Review form</h2>
          <p className="text-sm text-stone-600">Look up existing forms and submit client responses.</p>
          <span className="block text-sm font-medium underline">View forms →</span>
        </Link>
      </nav>

    </div>
  );
}
