import SendToTripleseat from "./SendToTripleseat";

/** Per-response Tripleseat result plus the "Send to Tripleseat" button (hidden once written). */
export default function TripleseatStatus({
  eventId,
  responseId,
  send,
}: {
  eventId: string;
  responseId: string;
  send?: { status: string; detail: string; sentAt: string };
}) {
  const label: Record<string, string> = {
    updated: "Sent to Tripleseat",
    dry_run: "Dry run (nothing written to Tripleseat)",
    failed: "Send failed",
    sending: "Sending...",
  };
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-t border-stone-100 pt-3">
      <div className="text-xs text-stone-500">
        {send ? (
          <>
            <span className={send.status === "failed" ? "text-red-600" : send.status === "updated" ? "text-emerald-700" : ""}>
              Tripleseat: {label[send.status] ?? send.status}
            </span>{" "}
            · {send.sentAt} UTC
            {send.detail && <pre className="mt-1 max-w-xl whitespace-pre-wrap font-mono">{send.detail}</pre>}
          </>
        ) : (
          "Tripleseat: not sent yet"
        )}
      </div>
      {send?.status !== "updated" && <SendToTripleseat eventId={eventId} responseId={responseId} />}
    </div>
  );
}
