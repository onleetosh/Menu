import Link from "next/link";

export default function Home() {
  return (
    <div className="card space-y-3">
      <h1 className="text-2xl font-semibold">Event Menu Selections</h1>
      <p className="text-stone-600">
        Guests: open the link your event coordinator sent you to choose your menu.
      </p>
      <Link href="/team" className="text-sm text-stone-500 underline">
        Team login
      </Link>
    </div>
  );
}
