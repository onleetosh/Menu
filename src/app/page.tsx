import Link from "next/link";

export default function Home() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Event Menu Selections</h1>
        <p className="text-stone-600">Create guest menu forms and review submissions from one place.</p>
      </header>

      <nav className="grid gap-4 sm:grid-cols-2" aria-label="Menu tools">
        <Link
          href="/team/create"
          className="card block space-y-3 transition-colors hover:border-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
        >
          <h2 className="text-lg font-semibold">Create form</h2>
          <p className="text-sm text-stone-600">Build a guest menu form from a PDF, Excel workbook, or saved template.</p>
          <span className="block text-sm font-medium underline">Get started →</span>
        </Link>
        <Link
          href="/team/forms"
          className="card block space-y-3 transition-colors hover:border-stone-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
        >
          <h2 className="text-lg font-semibold">Review forms</h2>
          <p className="text-sm text-stone-600">Browse existing menu forms and review guest responses.</p>
          <span className="block text-sm font-medium underline">View forms →</span>
        </Link>
      </nav>

      <p className="text-sm text-stone-500">
        Guests: open the link your event coordinator sent you to choose your menu.
      </p>
    </div>
  );
}
