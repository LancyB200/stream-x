import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Eye, Play, Radio, Sparkles, Video } from "lucide-react";
import AppShell from "../components/AppShell";
import Avatar from "../components/Avatar";
import CategoryIcon from "../components/CategoryIcon";
import EmptyState from "../components/EmptyState";
import StreamCard, { StreamGridSkeleton } from "../components/StreamCard";
import { apiFetch, assetUrl, isLoggedIn } from "../lib/api";
import { CATEGORIES } from "../lib/constants";
import { formatCount, formatUptime } from "../lib/format";

const REFRESH_MS = 20000;


function FeaturedStream({ stream }) {

  const thumb = assetUrl(stream.thumbnailUrl);

  return (
    <section className="featured">

      {thumb && <div className="featured-glow" style={{ backgroundImage: `url(${thumb})` }} />}

      <Link to={`/live/${stream.id}`} className="featured-media">
        {thumb ? (
          <img src={thumb} alt="" />
        ) : (
          <div className="thumb-fallback">
            <CategoryIcon category={stream.category} size={64} />
          </div>
        )}
        <span className="badge badge-live">LIVE</span>
        <span className="featured-play"><Play size={28} fill="currentColor" /></span>
      </Link>

      <div className="featured-info">
        <span className="eyebrow"><Sparkles size={14} /> Featured live</span>
        <div className="featured-creator">
          <Avatar name={stream.creator} size="lg" live />
          <div>
            <Link to={`/channel/${stream.creator}`} className="featured-name">{stream.creator}</Link>
            <span className="muted">{stream.category}</span>
          </div>
        </div>
        <h1>{stream.title}</h1>
        {stream.description && <p className="featured-desc">{stream.description}</p>}
        <div className="featured-stats">
          <span><Eye size={15} /> {formatCount(stream.viewers)} watching</span>
          {stream.startedAt && <span><Radio size={15} /> Live for {formatUptime(stream.startedAt)}</span>}
        </div>
        <Link to={`/live/${stream.id}`} className="btn btn-primary">
          <Play size={16} fill="currentColor" /> Watch now
        </Link>
      </div>

    </section>
  );

}


function WelcomeHero() {
  return (
    <section className="welcome">
      <div className="welcome-text">
        <span className="eyebrow"><Radio size={14} /> Live streaming, right in your browser</span>
        <h1>Go live in seconds.<br /><span className="gradient-text">Build your community.</span></h1>
        <p>
          Stream your camera or screen with no extra software, chat with your audience in real time,
          and grow a following that gets notified when you're live.
        </p>
        <div className="welcome-actions">
          <Link to={isLoggedIn() ? "/create-stream" : "/register"} className="btn btn-primary btn-lg">
            <Video size={18} /> Start streaming
          </Link>
          <Link to="/browse" className="btn btn-secondary btn-lg">Explore channels</Link>
        </div>
      </div>
      <div className="welcome-art" aria-hidden="true">
        <div className="art-card art-1"><span className="badge badge-live">LIVE</span></div>
        <div className="art-card art-2" />
        <div className="art-chat">
          <p><b style={{ color: "#a78bfa" }}>nova</b> this is so smooth 🔥</p>
          <p><b style={{ color: "#f472b6" }}>kai</b> hello from Nairobi 👋</p>
          <p><b style={{ color: "#34d399" }}>mira</b> first stream? nice setup</p>
        </div>
      </div>
    </section>
  );
}


function Home() {

  const [streams, setStreams] = useState([]);
  const [followed, setFollowed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loggedIn = isLoggedIn();


  useEffect(() => {

    const controller = new AbortController();

    const load = async () => {
      try {
        const [liveData, followData] = await Promise.all([
          apiFetch("/api/streams/live?sort=viewers", { signal: controller.signal }),
          loggedIn
            ? apiFetch("/api/me/following", { auth: true, signal: controller.signal }).catch(() => ({ channels: [] }))
            : Promise.resolve({ channels: [] }),
        ]);
        setStreams(liveData.streams);
        setFollowed(followData.channels.filter((c) => c.live).map((c) => c.username));
        setError("");
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    const first = setTimeout(load, 0);
    const interval = setInterval(load, REFRESH_MS);

    return () => {
      controller.abort();
      clearTimeout(first);
      clearInterval(interval);
    };

  }, [loggedIn]);


  const featured = streams[0];
  const followedStreams = streams.filter((s) => followed.includes(s.creator));
  const countByCategory = streams.reduce((acc, s) => ({ ...acc, [s.category]: (acc[s.category] || 0) + 1 }), {});


  return (
    <AppShell>
      <div className="page">

        {loading ? (
          <div className="featured skeleton" style={{ height: 360 }} />
        ) : featured ? (
          <FeaturedStream stream={featured} />
        ) : (
          <WelcomeHero />
        )}

        {error && <div className="alert alert-error">{error}</div>}

        {followedStreams.length > 0 && (
          <section className="section">
            <div className="section-head">
              <h2>Live channels you follow</h2>
            </div>
            <div className="stream-grid">
              {followedStreams.map((s) => <StreamCard key={s.id} stream={s} />)}
            </div>
          </section>
        )}

        <section className="section">
          <div className="section-head">
            <h2><span className="dot-live" /> Live now</h2>
            <Link to="/browse" className="link-more">Browse all <ArrowRight size={15} /></Link>
          </div>

          {loading ? (
            <StreamGridSkeleton count={4} />
          ) : streams.length === 0 ? (
            <EmptyState
              icon={Radio}
              title="Nobody is live right now"
              text="Be the first — your stream will show up here for everyone."
            >
              <Link to={loggedIn ? "/create-stream" : "/register"} className="btn btn-primary">
                <Video size={16} /> Start streaming
              </Link>
            </EmptyState>
          ) : (
            <div className="stream-grid">
              {streams.slice(0, 12).map((s) => <StreamCard key={s.id} stream={s} />)}
            </div>
          )}
        </section>

        <section className="section">
          <div className="section-head">
            <h2>Categories</h2>
          </div>
          <div className="category-grid">
            {CATEGORIES.map((name) => (
              <Link
                key={name}
                to={`/browse?category=${encodeURIComponent(name)}`}
                className={`category-tile cat-${name.replace(/\s+/g, "-").toLowerCase()}`}
              >
                <CategoryIcon category={name} size={26} />
                <strong>{name}</strong>
                <small>{countByCategory[name] ? `${countByCategory[name]} live` : "Explore"}</small>
              </Link>
            ))}
          </div>
        </section>

      </div>
    </AppShell>
  );

}

export default Home;
