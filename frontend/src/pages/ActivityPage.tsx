import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ActivityEvent, CursorPage } from "@shared";
import { apiClient } from "../lib/apiClient";
import { queryKeys } from "../lib/queryKeys";
import { formatTime } from "../lib/format";
import { Icon, type IconName } from "../lib/icons";
import { Avatar } from "../components/ui/Avatar";
import { ActivityMessage } from "../components/ui/ActivityMessage";
import { Spinner } from "../components/ui/Spinner";
import { ErrorState } from "../components/ui/ErrorState";
import { EmptyState } from "../components/ui/EmptyState";

const FILTER_GROUPS: { id: string; label: string; icon: IconName; types: string[] }[] = [
  { id: "all", label: "All", icon: "layers", types: [] },
  { id: "session", label: "Join / Leave", icon: "log-in", types: ["join", "leave"] },
  { id: "deaths", label: "Deaths", icon: "skull", types: ["death"] },
  { id: "kills", label: "Kills", icon: "swords", types: ["player_kill", "mob_kill"] },
  { id: "dimension", label: "Dimension", icon: "portal", types: ["dimension_change"] },
  { id: "spawn", label: "Spawn", icon: "sprout", types: ["spawn", "respawn"] },
  { id: "xp", label: "XP", icon: "star", types: ["xp_update"] },
  { id: "items", label: "Items", icon: "gem", types: ["item_collect"] },
];

const PAGE_SIZE = 15;

export default function ActivityPage() {
  const [groupId, setGroupId] = useState("all");
  const [cursor, setCursor] = useState("");
  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const group = FILTER_GROUPS.find((g) => g.id === groupId) ?? FILTER_GROUPS[0]!;
  const types = group.types.join(",");

  const selectGroup = (id: string) => {
    setGroupId(id);
    setCursor("");
    setCursorHistory([]);
  };

  const { data, isLoading, isError, error, isFetching } = useQuery<
    CursorPage<ActivityEvent>
  >({
    queryKey: queryKeys.activity.list({
      group: groupId,
      types,
      limit: String(PAGE_SIZE),
      cursor,
    }),
    queryFn: () => {
      const params = new URLSearchParams();
      if (types) params.set("type", types);
      params.set("limit", String(PAGE_SIZE));
      if (cursor) params.set("cursor", cursor);
      return apiClient.get<CursorPage<ActivityEvent>>(
        `/activity?${params.toString()}`,
      );
    },
    placeholderData: keepPreviousData,
  });

  const events = data?.items ?? [];
  const canGoNext = Boolean(data?.hasMore && data?.nextCursor);
  const canGoPrev = cursorHistory.length > 0;

  const goNext = () => {
    if (!data?.nextCursor) return;
    setCursorHistory((prev) => [...prev, cursor]);
    setCursor(data.nextCursor);
  };

  const goPrev = () => {
    setCursorHistory((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      const previous = next.pop()!;
      setCursor(previous);
      return next;
    });
  };

  return (
    <section className="space-y-6">
      {/* Page header */}
      <div className="animate-fade-up">
        <p className="eyebrow flex items-center gap-2">
          <Icon name="activity" className="h-3.5 w-3.5 text-grass-400" />
          Realtime Feed
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-100">
          Activity
        </h1>
      </div>

      {/* Filter pills */}
      <div
        role="tablist"
        aria-label="Filter aktivitas"
        className="animate-fade-up flex flex-wrap gap-2"
      >
        {FILTER_GROUPS.map((g) => {
          const active = groupId === g.id;
          return (
            <button
              key={g.id}
              role="tab"
              aria-selected={active}
              onClick={() => selectGroup(g.id)}
              className={`focus-ring inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-200 ${active
                  ? "bg-grass-500/15 text-grass-300 ring-1 ring-inset ring-grass-400/30 shadow-glow"
                  : "border border-white/[0.07] bg-white/[0.03] text-slate-400 hover:border-white/[0.14] hover:text-slate-200"
                }`}
            >
              <Icon name={g.icon} className="h-3.5 w-3.5" />
              {g.label}
            </button>
          );
        })}
      </div>

      {/* Timeline */}
      {isLoading ? (
        <div className="glass-card">
          <Spinner label="Memuat aktivitas..." />
        </div>
      ) : isError ? (
        <ErrorState error={error} />
      ) : events.length === 0 ? (
        <EmptyState message="Belum ada aktivitas untuk filter ini." icon="activity" />
      ) : (
        <>
          <ol
            className={`glass-card animate-fade-up relative mx-2 space-y-0 overflow-hidden p-3 transition-opacity duration-200 sm:mx-0 sm:p-4 ${isFetching ? "opacity-50" : "opacity-100"
              }`}
          >
            {/* Vertical timeline rail */}
            <span
              aria-hidden="true"
              className="absolute bottom-6 left-[34px] top-6 w-px bg-gradient-to-b from-grass-400/30 via-white/[0.07] to-transparent sm:left-[38px]"
            />
            {events.map((event) => (
              <li
                key={event.id}
                className="relative flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-white/[0.04]"
              >
                <span className="relative z-10 ring-4 ring-night-900/60 rounded-xl">
                  <Avatar name={event.playerName} size={36} className="rounded-xl" avatarUuid={event.avatarUuid} />
                </span>
                <ActivityMessage
                  event={event}
                  className="relative z-10 min-w-0 flex-1 truncate text-sm"
                />
                <span className="relative z-10 shrink-0 font-mono text-[11px] font-medium tabular-nums text-slate-500">
                  {formatTime(event.createdAt)}
                </span>
              </li>
            ))}
          </ol>

          {/* Pagination */}
          {(canGoNext || canGoPrev) && (
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={goPrev}
                disabled={!canGoPrev || isFetching}
                className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-5 py-2 text-sm font-bold text-slate-300 transition-all hover:border-grass-400/30 hover:text-grass-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="chevron-left" className="h-4 w-4" />
                Previous
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={!canGoNext || isFetching}
                className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-5 py-2 text-sm font-bold text-slate-300 transition-all hover:border-grass-400/30 hover:text-grass-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
                <Icon name="chevron-right" className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
