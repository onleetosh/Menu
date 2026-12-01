"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SendToTripleseat({ eventId, responseId }: { eventId: string; responseId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    setBusy(true);
    setError("");
    const res = await fetch(
      `/api/team/events/${encodeURIComponent(eventId)}/responses/${encodeURIComponent(responseId)}/tripleseat`,
      { method: "POST" },
    );
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setError(data.error ?? "Could not send to Tripleseat");
    router.refresh();
  }

  return (
    <div className="space-y-1">
      <button type="button" className="btn-secondary" onClick={send} disabled={busy}>
        {busy ? "Sending..." : "Send to Tripleseat"}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
