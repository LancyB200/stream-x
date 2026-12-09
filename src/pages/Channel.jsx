import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalendarDays, Eye, Pencil, Radio, Users, Video, VideoOff } from "lucide-react";
import AppShell from "../components/AppShell";
import Avatar from "../components/Avatar";
import EmptyState from "../components/EmptyState";
import FollowButton from "../components/FollowButton";
import StreamCard, { StreamGridSkeleton } from "../components/StreamCard";
import { apiFetch } from "../lib/api";
import { formatCount, formatDate, formatUptime } from "../lib/format";

function hueFor(name = "") {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

function Channel() {

  const { username } = useParams();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [followers, setFollowers] = useState(0);

  useEffect(() => {

    const controller = new AbortController();

    apiFetch(`/api/channels/${encodeURIComponent(username)}`, { auth: true, signal: controller.signal })
      .then((result) => {
        setData(result);
        setFollowers(result.channel.followers);
        setError("");
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      });

    return () => controller.abort();

  }, [username]);


  if (error) {
    return (
      <AppShell>
        <div className="page">
          <EmptyState icon={VideoOff} title="Channel not found" text={error}>
            <Link to="/browse" className="btn btn-primary">Browse channels</Link>
          </EmptyState>
        </div>
      </AppShell>
    );
  }


  const channel = data?.channel;
  const live = channel?.liveStream;
  const past = (data?.streams || []).filter((s) => s.status !== "Live");
  const hue = hueFor(username);


  return (
    <AppShell>

      <div
        className="channel-banner"
        style={{
          background: `radial-gradient(circle at 20% 20%, hsl(${hue} 80% 45% / .55), transparent 55%),
                       radial-gradient(circle at 85% 30%, hsl(${(hue + 60) % 360} 80% 50% / .4), transparent 50%),
                       linear-gradient(180deg, #17131f, var(--bg))`,
        }}
      />

      <div className="page channel-page">

        <header className="channel-head">
          <Avatar name={username} size="xl" live={Boolean(live)} />
          <div className="channel-id">
            <h1>{channel?.username || username}</h1>
            <p className="muted channel-meta">
              <span><Users size={15} /> {formatCount(followers)} {followers === 1 ? "follower" : "followers"}</span>
              <span><Video size={15} /> {channel?.totalBroadcasts ?? 0} {channel?.totalBroadcasts === 1 ? "broadcast" : "broadcasts"}</span>
              {channel?.createdAt && <span><CalendarDays size={15} /> Joined {formatDate(channel.createdAt)}</span>}
            </p>
          </div>
          <div className="channel-actions">
            {channel?.isOwner ? (
              <>
                <Link to="/settings" className="btn btn-secondary"><Pencil size={16} /> Edit profile</Link>
                <Link to="/create-stream" className="btn btn-primary"><Video size={16} /> Go live</Link>
              </>
            ) : channel ? (
              <FollowButton
                key={channel.username}
                username={channel.username}
                initialFollowing={channel.following}
                onChange={(result) => setFollowers(result.followers)}
              />
            ) : null}
          </div>
        </header>

        {channel?.bio && <p className="channel-bio">{channel.bio}</p>}

        {live && (
          <Link to={`/live/${live.id}`} className="channel-live">
            <span className="badge badge-live">LIVE</span>
            <div>
              <strong>{live.title}</strong>
              <span className="muted">
                {live.category} · <Eye size={13} /> {formatCount(live.viewers)} watching
                {live.startedAt && <> · {formatUptime(live.startedAt)}</>}
              </span>
            </div>
            <span className="btn btn-primary btn-sm"><Radio size={15} /> Watch</span>
          </Link>
        )}

        <section className="section">
          <div className="section-head">
            <h2>Recent broadcasts</h2>
          </div>

          {!data ? (
            <StreamGridSkeleton count={4} />
          ) : past.length === 0 ? (
            <EmptyState
              icon={VideoOff}
              title="No broadcasts yet"
              text={channel.isOwner ? "Your past streams will appear here." : `${channel.username} hasn't streamed yet.`}
            />
          ) : (
            <div className="stream-grid">
              {past.map((s) => <StreamCard key={s.id} stream={s} showCreator={false} />)}
            </div>
          )}
        </section>

      </div>

    </AppShell>
  );

}

export default Channel;
