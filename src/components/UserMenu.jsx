import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LayoutDashboard, LogOut, Settings, Tv } from "lucide-react";
import Avatar from "./Avatar";
import { clearSession, getUser } from "../lib/api";

function UserMenu() {

  const navigate = useNavigate();
  const user = getUser();
  const name = user?.username || "You";

  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {

    if (!open) return;

    const onClick = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };

  }, [open]);

  const logout = () => {
    clearSession();
    setOpen(false);
    navigate("/");
  };

  return (
    <div className="user-menu" ref={rootRef}>

      <button
        type="button"
        className="avatar-button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
      >
        <Avatar name={name} size="sm" />
      </button>

      {open && (
        <div className="menu" role="menu">

          <div className="menu-header">
            <Avatar name={name} size="md" />
            <div>
              <strong>{name}</strong>
              <small>{user?.email}</small>
            </div>
          </div>

          <Link role="menuitem" to={`/channel/${name}`} onClick={() => setOpen(false)}>
            <Tv size={16} /> My channel
          </Link>
          <Link role="menuitem" to="/dashboard" onClick={() => setOpen(false)}>
            <LayoutDashboard size={16} /> Creator dashboard
          </Link>
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)}>
            <Settings size={16} /> Settings
          </Link>

          <div className="menu-divider" />

          <button type="button" role="menuitem" onClick={logout}>
            <LogOut size={16} /> Log out
          </button>

        </div>
      )}

    </div>
  );

}

export default UserMenu;
