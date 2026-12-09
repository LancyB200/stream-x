import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Compass, Menu, Search, Video } from "lucide-react";
import Logo from "./Logo";
import UserMenu from "./UserMenu";
import { isLoggedIn } from "../lib/api";

function TopNav({ onToggleSidebar }) {

  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const loggedIn = isLoggedIn();

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/browse?q=${encodeURIComponent(q)}` : "/browse");
  };

  return (
    <header className="topnav">

      <div className="topnav-left">
        {onToggleSidebar && (
          <button type="button" className="icon-btn" onClick={onToggleSidebar} aria-label="Toggle sidebar">
            <Menu size={20} />
          </button>
        )}
        <Logo />
        <nav className="topnav-links">
          <NavLink to="/browse">
            <Compass size={17} /> Browse
          </NavLink>
        </nav>
      </div>

      <form className="topnav-search" onSubmit={submit} role="search">
        <Search size={17} />
        <input
          type="search"
          placeholder="Search streams, creators, categories"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search"
        />
        <kbd>↵</kbd>
      </form>

      <div className="topnav-right">
        {loggedIn ? (
          <>
            <Link to="/create-stream" className="btn btn-primary btn-sm">
              <Video size={16} /> <span className="hide-sm">Go Live</span>
            </Link>
            <UserMenu />
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-ghost btn-sm">Log in</Link>
            <Link to="/register" className="btn btn-primary btn-sm nav-signup">Sign up</Link>
          </>
        )}
      </div>

    </header>
  );

}

export default TopNav;
