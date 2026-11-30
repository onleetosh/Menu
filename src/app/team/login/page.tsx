"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/team/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    setBusy(false);
    if (!res.ok) {
      setError((await res.json()).error ?? "Login failed");
      return;
    }
    const next = params.get("next") ?? "";
    router.replace(/^\/(?![/\\])/.test(next) ? next : "/");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="card mx-auto mt-24 max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">Relentless Tool</h1>
      <p className="text-sm text-stone-600">Enter the team PIN to manage guest menu forms.</p>
      <input
        type="password"
        inputMode="numeric"
        autoFocus
        value={pin}
        onChange={(e) => setPin(e.target.value)}
        placeholder="PIN"
        className="input"
        aria-label="Team PIN"
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy || !pin} className="btn-primary w-full">
        {busy ? "Checking..." : "Enter"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
