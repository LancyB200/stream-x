// Initial-letter avatar with a stable colour per username.

function hueFor(name) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

function Avatar({ name = "?", size = "md", live = false, className = "" }) {

  const hue = hueFor(name);

  return (
    <span
      className={`avatar avatar-${size} ${live ? "is-live" : ""} ${className}`}
      style={{
        background: `linear-gradient(135deg, hsl(${hue} 70% 55%), hsl(${(hue + 40) % 360} 75% 45%))`,
      }}
      aria-hidden="true"
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );

}

export default Avatar;
