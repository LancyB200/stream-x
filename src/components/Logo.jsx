import { Link } from "react-router-dom";

function Logo({ to = "/", compact = false }) {
  return (
    <Link to={to} className="logo" aria-label="StreamX home">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
          <path d="M8 5.5v13l10.5-6.5L8 5.5z" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <span className="logo-text">
          Stream<span>X</span>
        </span>
      )}
    </Link>
  );
}

export default Logo;
