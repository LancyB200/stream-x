export function formatDuration(totalSeconds) {

  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (value) => String(value).padStart(2, "0");

  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;

}


export function formatHours(totalSeconds) {

  const hours = (totalSeconds || 0) / 3600;

  if (hours === 0) return "0h";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;

  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;

}


export function formatCount(value) {

  const n = Number(value) || 0;

  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;

  return String(n);

}


export function secondsSince(date) {

  if (!date) return 0;

  return Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));

}


export function timeAgo(date) {

  if (!date) return "";

  const seconds = secondsSince(date);

  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 86400 * 7) return `${Math.floor(seconds / 86400)}d ago`;

  return new Date(date).toLocaleDateString();

}


export function formatClock(date) {

  if (!date) return "";

  return new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

}


// "2h 14m" style uptime for stream cards.
export function formatUptime(date) {
  const total = secondsSince(date);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}


export function formatDate(date) {
  if (!date) return "";
  return new Date(date).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
}
