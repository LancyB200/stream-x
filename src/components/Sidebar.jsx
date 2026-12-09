import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Compass, Heart, Home, Radio } from "lucide-react";
import Avatar from "./Avatar";
import { apiFetch, isLoggedIn } from "../lib/api";
import { formatCount } from "../lib/format";

const REFRESH_MS = 30000;

function ChannelRow({ username, live, stream, collapsed }) {
  return (
    <Link
      to={live && stream ? `/live/${stream.id}` : `/channel/${username}`}
      className="side-channel"
      title={collapsed ? `${username}${live ? " — live" : ""}` : undefined}
    >
      <Avatar name={username} size="sm" live={live} />
      {!collapsed && (
        <>
          <span className="side-channel-text">
            <strong>{username}</strong>
            <small>{live && stream ? stream.category : "Offline"}</small>
          </span>
          {live && stream && (
            <span className="side-channel-viewers">
              <i className="dot-live" /> {formatCount(stream.viewers)}
            </span>
          )}
        </>
      )}
    </Link>
  );
}

function Sidebar({ collapsed }) {

  const loggedIn = isLoggedIn();

  const [following, setFollowing] = useState([]);
  const [live, setLive] = useState([]);

  useEffect(() => {

    const controller = new AbortController();

    const load = async () => {
      try {
        const [liveData, followData] = await Promise.all([
          apiFetch("/api/streams/live?sort=viewers", { signal: controller.signal }),
          loggedIn
            ? apiFetch("/api/me/following", { auth: true, signal: controller.signal })
            : Promise.resolve({ channels: [] }),
        ]);
        setLive(liveData.streams.slice(0, 8));
        setFollowing(followData.channels);
      } catch {
        // sidebar is non-critical; keep last data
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

  const followedNames = new Set(following.map((c) => c.username));
  const recommended = live.filter((s) => !followedNames.has(s.creator));

  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>

      <nav className="side-nav">
        <NavLink to="/" end title="Home"><Home size={19} />{!collapsed && <span>Home</span>}</NavLink>
        <NavLink to="/browse" title="Browse"><Compass size={19} />{!collapsed && <span>Browse</span>}</NavLink>
      </nav>

      {loggedIn && (
        <section className="side-section">
          <h4>{collapsed ? <Heart size={15} /> : "Followed channels"}</h4>
          {following.length === 0 && !collapsed && (
            <p className="side-empty">Follow creators to see them here.</p>
          )}
          {following.map((c) => (
            <ChannelRow key={c.username} {...c} collapsed={collapsed} />
          ))}
        </section>
      )}

      <section className="side-section">
        <h4>{collapsed ? <Radio size={15} /> : "Live channels"}</h4>
        {recommended.length === 0 && !collapsed && (
          <p className="side-empty">No one else is live right now.</p>
        )}
        {recommended.map((s) => (
          <ChannelRow
            key={s.id}
            username={s.creator}
            live
            stream={s}
            collapsed={collapsed}
          />
        ))}
      </section>

    </aside>
  );

}

export default Sidebar;
