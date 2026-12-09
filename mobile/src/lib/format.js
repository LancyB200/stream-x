export function formatCount(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export function formatUptime(date) {
  if (!date) return "";
  const total = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${Math.max(1, minutes)}m`;
}

export function formatDate(date) {
  if (!date) return "";
  return new Date(date).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
}
