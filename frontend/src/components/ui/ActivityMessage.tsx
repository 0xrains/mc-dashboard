import type { ActivityEvent } from "@shared";
import { formatActivitySegments } from "../../lib/activity";
import { EVENT_TEXT_COLOR } from "./EventBadge";

/** Pesan aktivitas: nama player bold, teks aktivitas berwarna per tipe event. */
export function ActivityMessage({
  event,
  className = "",
}: {
  event: ActivityEvent;
  className?: string;
}) {
  return (
    <span className={className}>
      {formatActivitySegments(event).map((segment, i) =>
        segment.kind === "player" ? (
          <strong key={i} className="font-bold text-slate-100">
            {segment.text}
          </strong>
        ) : (
          <span key={i} className={EVENT_TEXT_COLOR[event.type] ?? "text-slate-300"}>
            {segment.text}
          </span>
        ),
      )}
    </span>
  );
}
