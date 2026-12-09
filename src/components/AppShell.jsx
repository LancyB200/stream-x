import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import TopNav from "./TopNav";

const STORAGE_KEY = "streamx_sidebar_collapsed";

// Public layout: top navigation + channel sidebar + page content.

function AppShell({ children, defaultCollapsed, className = "" }) {

  const location = useLocation();

  const [collapsed, setCollapsed] = useState(() =>
    defaultCollapsed ?? localStorage.getItem(STORAGE_KEY) === "1"
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close the mobile drawer whenever the page changes.
  useEffect(() => {
    const timer = setTimeout(() => setMobileOpen(false), 0);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  const toggle = () => {
    if (window.matchMedia("(max-width: 900px)").matches) {
      setMobileOpen((open) => !open);
      return;
    }
    setCollapsed((value) => {
      const next = !value;
      if (defaultCollapsed === undefined) localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  };

  return (
    <div className={`shell ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "sidebar-open" : ""} ${className}`}>
      <TopNav onToggleSidebar={toggle} />
      <Sidebar collapsed={collapsed && !mobileOpen} />
      {mobileOpen && <div className="drawer-backdrop" onClick={() => setMobileOpen(false)} />}
      <main className="shell-main">{children}</main>
    </div>
  );

}

export default AppShell;
