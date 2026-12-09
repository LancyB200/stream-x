import { Link } from "react-router-dom";
import { Eye } from "lucide-react";
import Avatar from "./Avatar";
import CategoryIcon from "./CategoryIcon";
import { assetUrl } from "../lib/api";
import { formatCount, formatDate, formatUptime } from "../lib/format";

// Card for a live stream or past broadcast.

function StreamCard({ stream, showCreator = true }) {

  const isLive = stream.status === "Live";
  const thumb = assetUrl(stream.thumbnailUrl);
  const href = `/live/${stream.id}`;

  return (
    <article className="stream-card">

      <Link to={href} className="thumb" aria-label={`Watch ${stream.title}`}>

        {thumb ? (
          <img src={thumb} alt="" loading="lazy" />
        ) : (
          <div className={`thumb-fallback cat-${(stream.category || "").replace(/\s+/g, "-").toLowerCase()}`}>
            <CategoryIcon category={stream.category} size={38} />
          </div>
        )}

        {isLive ? (
          <span className="badge badge-live">LIVE</span>
        ) : (
          <span className="badge badge-muted">{stream.status === "Scheduled" ? "UPCOMING" : "ENDED"}</span>
        )}

        {isLive && (
          <span className="thumb-meta">
            <Eye size={13} /> {formatCount(stream.viewers)}
          </span>
        )}

        {isLive && stream.startedAt && (
          <span className="thumb-meta right">{formatUptime(stream.startedAt)}</span>
        )}

      </Link>

      <div className="stream-card-body">

        {showCreator && (
          <Link to={`/channel/${stream.creator}`} aria-label={stream.creator}>
            <Avatar name={stream.creator} size="md" live={isLive} />
          </Link>
        )}

        <div className="stream-card-text">
          <Link to={href} className="stream-card-title" title={stream.title}>
            {stream.title}
          </Link>
          {showCreator && (
            <Link to={`/channel/${stream.creator}`} className="stream-card-creator">
              {stream.creator}
            </Link>
          )}
          <span className="stream-card-sub">
            {stream.category}
            {!isLive && stream.startedAt && <> · {formatDate(stream.startedAt)}</>}
            {!isLive && stream.peakViewers > 0 && <> · {formatCount(stream.peakViewers)} peak</>}
          </span>
        </div>

      </div>

    </article>
  );

}


export function StreamGridSkeleton({ count = 8 }) {
  return (
    <div className="stream-grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="stream-card skeleton-card">
          <div className="thumb skeleton" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

export default StreamCard;
