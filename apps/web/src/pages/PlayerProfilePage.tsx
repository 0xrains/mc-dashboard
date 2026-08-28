import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import type { ActivityEvent, PlayerProfile } from "@tomodaki/shared";
import { apiClient, ApiError } from "../lib/apiClient";
import { queryKeys } from "../lib/queryKeys";
import { DIMENSION_LABELS, EVENT_META } from "../lib/constants";
import { formatActivityMessage } from "../lib/activity";
import { formatDate, formatDuration, formatTime } from "../lib/format";
import { Spinner } from "../components/ui/Spinner";
import { ErrorState } from "../components/ui/ErrorState";
import { EmptyState } from "../components/ui/EmptyState";
import { NotFound } from "../components/ui/NotFound";
import { StatItem } from "../components/players/StatItem";

export default function PlayerProfilePage() {
  const { id } = useParams();
  const playerId = id ?? "";

  const profileQuery = useQuery<PlayerProfile>({
    queryKey: queryKeys.players.detail(playerId),
    queryFn: () => apiClient.get<PlayerProfile>(`/players/${playerId}`),
    enabled: Boolean(playerId),
  });

  const activityQuery = useQuery<ActivityEvent[]>({
    queryKey: queryKeys.players.detailActivity(playerId),
    queryFn: () =>
      apiClient.get<ActivityEvent[]>(`/players/${playerId}/activity`),
    enabled: Boolean(playerId) && profileQuery.isSuccess,
  });

  if (!playerId) return <NotFound />;
  if (profileQuery.isLoading) return <Spinner />;
  if (profileQuery.isError) {
    if (profileQuery.error instanceof ApiError && profileQuery.error.status === 404) {
      return <NotFound />;
    }
    return <ErrorState error={profileQuery.error} />;
  }

  const player = profileQuery.data;
  if (!player) return null;

  const stats = player.stats;

  return (
    <section className="space-y-6">
      <Link
        to="/players"
        className="text-sm text-emerald-400 transition-colors hover:text-emerald-300"
      >
        ← Back to players
      </Link>

      {/* Header */}
      <div className="rounded-xl border border-slate-800 bg-surface-light p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">{player.name}</h1>
            <p className="mt-1 text-sm text-slate-400">
              Dimension:{" "}
              {DIMENSION_LABELS[player.currentDimension] ?? player.currentDimension}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-bold ${
              player.online
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-slate-700/40 text-slate-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                player.online ? "bg-emerald-400" : "bg-slate-500"
              }`}
            />
            {player.online ? "Online" : "Offline"}
          </span>
        </div>
      </div>

      {/* Stats */}
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <StatItem
          label="Playtime"
          value={formatDuration(stats?.playtimeSeconds ?? null)}
        />
        <StatItem label="Deaths" value={String(stats?.deaths ?? 0)} />
        <StatItem label="Player Kills" value={String(stats?.playerKills ?? 0)} />
        <StatItem label="Mob Kills" value={String(stats?.mobKills ?? 0)} />
        <StatItem label="Joins" value={String(stats?.joins ?? 0)} />
      </dl>

      {/* Info */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-surface-light p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            First Joined
          </p>
          <p className="mt-1 font-medium text-slate-200">
            {formatDate(player.firstJoinedAt)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-surface-light p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Last Seen
          </p>
          <p className="mt-1 font-medium text-slate-200">
            {player.online ? "Online" : formatDate(player.lastSeenAt)}
          </p>
        </div>
      </div>

      {/* Recent activity */}
      <div className="rounded-xl border border-slate-800 bg-surface-light p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-400">
          Recent Activity
        </h2>

        {activityQuery.isLoading ? (
          <Spinner />
        ) : activityQuery.isError ? (
          <ErrorState error={activityQuery.error} />
        ) : !activityQuery.data || activityQuery.data.length === 0 ? (
          <EmptyState message="Belum ada aktivitas untuk player ini." />
        ) : (
          <ul className="divide-y divide-slate-800">
            {activityQuery.data.map((event) => {
              const meta = EVENT_META[event.type];
              return (
                <li key={event.id} className="flex items-start gap-3 py-2.5 text-sm">
                  <span className="mt-0.5 shrink-0 text-base" title={meta?.label}>
                    {meta?.icon ?? "•"}
                  </span>
                  <span className="flex-1 text-slate-200">
                    {formatActivityMessage(event)}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {formatTime(event.createdAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}