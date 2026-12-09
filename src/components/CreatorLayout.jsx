import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Compass, LayoutDashboard, Menu, PlusCircle, Settings, Tv } from "lucide-react";
import Logo from "./Logo";
import UserMenu from "./UserMenu";
import { getUser } from "../lib/api";

// Layout for the creator area (dashboard, settings, new stream).

function CreatorLayout({ title, actions, children }) {

  const location = useLocation();
  const username = getUser()?.username || "";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setOpen(false), 0);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  return (
    <div className={`creator ${open ? "nav-open" : ""}`}>

      <aside className="creator-nav">
        <div className="creator-nav-head">
          <Logo />
          <span className="creator-tag-label">Creator</span>
        </div>
        <nav>
          <NavLink to="/dashboard"><LayoutDashboard size={18} /> Overview</NavLink>
          <NavLink to="/create-stream"><PlusCircle size={18} /> New stream</NavLink>
          <NavLink to="/settings"><Settings size={18} /> Settings</NavLink>
          <div className="creator-nav-divider" />
          <NavLink to={`/channel/${username}`}><Tv size={18} /> My channel</NavLink>
          <NavLink to="/browse"><Compass size={18} /> Browse live</NavLink>
        </nav>
      </aside>

      {open && <div className="drawer-backdrop" onClick={() => setOpen(false)} />}

      <div className="creator-main">
        <header className="creator-top">
          <button type="button" className="icon-btn mobile-only" onClick={() => setOpen(!open)} aria-label="Menu">
            <Menu size={20} />
          </button>
          <h1>{title}</h1>
          <div className="creator-top-actions">
            {actions}
            <UserMenu />
          </div>
        </header>
        <div className="creator-content">{children}</div>
      </div>

    </div>
  );

}

export default CreatorLayout;
