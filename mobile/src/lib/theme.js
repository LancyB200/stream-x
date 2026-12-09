// Same palette as the StreamX website.
export const colors = {
  bg: "#09090d",
  bg2: "#0e0e14",
  surface: "#13131b",
  surface2: "#1a1a24",
  surface3: "#22222e",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.14)",
  text: "#ededf2",
  text2: "#a3a3b8",
  text3: "#6c6c82",
  accent: "#8b5cf6",
  accentSoft: "rgba(139,92,246,0.16)",
  accentText: "#b9a2fb",
  live: "#ef4444",
  success: "#22c55e",
  warn: "#f59e0b",
};

export const CATEGORIES = [
  "Gaming", "Music", "Sports", "Technology", "Creative", "Just Chatting", "Education", "Entertainment",
];

// Ionicons names + colours per category (fallback thumbnails, chips).
export const CATEGORY_STYLE = {
  Gaming: { icon: "game-controller", color: "#6d28d9" },
  Music: { icon: "musical-notes", color: "#be185d" },
  Sports: { icon: "trophy", color: "#15803d" },
  Technology: { icon: "hardware-chip", color: "#0369a1" },
  Creative: { icon: "color-palette", color: "#c2410c" },
  "Just Chatting": { icon: "chatbubbles", color: "#a21caf" },
  Education: { icon: "school", color: "#0f766e" },
  Entertainment: { icon: "film", color: "#a16207" },
};

export function categoryStyle(category) {
  return CATEGORY_STYLE[category] || { icon: "tv", color: "#4c1d95" };
}

export function hueFor(name = "") {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}
