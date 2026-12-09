import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Clock, Copy, ExternalLink, Eye, Plus, Radio, Search, Trash2, TrendingUp, Video, Clapperboard,
} from "lucide-react";
import CategoryIcon from "../components/CategoryIcon";
import ConfirmDialog from "../components/ConfirmDialog";
import CreatorLayout from "../components/CreatorLayout";
import EmptyState from "../components/EmptyState";
import Toast from "../components/Toast";
import { apiFetch, getUser } from "../lib/api";
import { formatCount, formatDate, formatHours, timeAgo } from "../lib/format";
import { useToast } from "../lib/useToast";

const EMPTY_STATS = { totalStreams: 0, liveNow: 0, currentViewers: 0, peakViewers: 0, totalBroadcastSeconds: 0 };


function StatCard({ icon: Icon, tone, label, value, hint }) {
  return (
    <div className="stat">
      <span className={`stat-icon tone-${tone}`}><Icon size={19} /></span>
      <div>
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        <small className="stat-hint">{hint}</small>
      </div>
    </div>
  );
}


function Dashboard() {

  const navigate = useNavigate();
  const username = getUser()?.username || "Streamer";

  const [streams, setStreams] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, showToast] = useToast();


  const loadStreams = useCallback(async () => {
    try {
      const data = await apiFetch("/api/my/streams", { auth: true });
      setStreams(data.streams);
      setStats(data.stats);
      setError("");
    } catch (err) {
      if (err.status === 401) {
        navigate("/login", { replace: true, state: { from: "/dashboard" } });
        return;
      }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [navigate]);


  useEffect(() => {
    const first = setTimeout(loadStreams, 0);
    const interval = setInterval(loadStreams, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [loadStreams]);


  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return streams.filter((s) =>
      (statusFilter === "All" || s.status === statusFilter) &&
      (!q || s.title.toLowerCase().includes(q) || s.category.toLowerCase().includes(q))
    );
  }, [streams, search, statusFilter]);


  const liveStream = streams.find((s) => s.status === "Live");


  const copyLink = async (stream) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/live/${stream.id}`);
      showToast("Viewer link copied", "success");
    } catch {
      showToast("Could not copy link", "error");
    }
  };


  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await apiFetch(`/api/streams/${pendingDelete.id}`, { method: "DELETE", auth: true });
      showToast("Stream deleted", "success");
      setPendingDelete(null);
      await loadStreams();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };


  return (
    <CreatorLayout
      title="Overview"
      actions={
        <Link to="/create-stream" className="btn btn-primary btn-sm">
          <Plus size={16} /> <span className="hide-sm">New stream</span>
        </Link>
      }
    >

      <section className="welcome-strip">
        <div>
          <h2>Welcome back, {username} 👋</h2>
          <p className="muted">Here's how your channel is doing.</p>
        </div>
        {liveStream ? (
          <Link to={`/studio/${liveStream.id}`} className="btn btn-live">
            <span className="dot-live" /> You're live — open studio
          </Link>
        ) : (
          <Link to="/create-stream" className="btn btn-primary">
            <Video size={16} /> Start streaming
          </Link>
        )}
      </section>

      {error && <div className="alert alert-error">{error}</div>}

      <section className="stats-grid">
        <StatCard icon={Eye} tone="violet" label="Watching now" value={formatCount(stats.currentViewers)}
          hint={stats.liveNow > 0 ? "You're live" : "No active stream"} />
        <StatCard icon={Clapperboard} tone="blue" label="Total streams" value={formatCount(stats.totalStreams)}
          hint="All time" />
        <StatCard icon={Clock} tone="green" label="Time live" value={formatHours(stats.totalBroadcastSeconds)}
          hint="Total broadcast time" />
        <StatCard icon={TrendingUp} tone="amber" label="Peak viewers" value={formatCount(stats.peakViewers)}
          hint="Best single stream" />
      </section>

      <section className="card">

        <div className="card-head wrap">
          <div>
            <h3>Your streams</h3>
            <p className="muted">{filtered.length} of {streams.length}</p>
          </div>
          <div className="toolbar">
            <label className="input-icon">
              <Search size={15} />
              <input
                type="search"
                className="input input-sm"
                placeholder="Search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search your streams"
              />
            </label>
            <div className="segmented">
              {["All", "Live", "Scheduled", "Ended"].map((status) => (
                <button
                  type="button"
                  key={status}
                  className={statusFilter === status ? "active" : ""}
                  onClick={() => setStatusFilter(status)}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="rows">
            {[0, 1, 2].map((i) => <div key={i} className="row skeleton" style={{ height: 64 }} />)}
          </div>
        ) : streams.length === 0 ? (
          <EmptyState icon={Radio} title="No streams yet" text="Create your first stream and go live in seconds.">
            <Link to="/create-stream" className="btn btn-primary"><Plus size={16} /> Create stream</Link>
          </EmptyState>
        ) : filtered.length === 0 ? (
          <p className="muted center pad">No streams match your filters.</p>
        ) : (
          <div className="rows">
            {filtered.map((stream) => (
              <div className="row" key={stream.id}>

                <span className={`row-icon cat-${stream.category.replace(/\s+/g, "-").toLowerCase()}`}>
                  <CategoryIcon category={stream.category} size={19} />
                </span>

                <div className="row-main">
                  <Link to={`/studio/${stream.id}`} className="row-title" title={stream.title}>{stream.title}</Link>
                  <small className="muted">
                    {stream.category} · {stream.visibility === "Private" ? "Unlisted" : "Public"} ·{" "}
                    {stream.status === "Live"
                      ? `${stream.viewers} watching`
                      : stream.startedAt
                        ? `${formatDate(stream.startedAt)} · peak ${stream.peakViewers}`
                        : `Created ${timeAgo(stream.createdAt)}`}
                  </small>
                </div>

                <span className={`status status-${stream.status.toLowerCase()}`}>
                  {stream.status === "Live" && <span className="dot-live" />}
                  {stream.status}
                </span>

                <div className="row-actions">
                  <Link to={`/studio/${stream.id}`} className="btn btn-secondary btn-sm">Studio</Link>
                  <button type="button" className="icon-btn" onClick={() => copyLink(stream)} title="Copy viewer link" aria-label="Copy viewer link">
                    <Copy size={16} />
                  </button>
                  <Link to={`/live/${stream.id}`} className="icon-btn" title="Open viewer page" aria-label="Open viewer page">
                    <ExternalLink size={16} />
                  </Link>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => setPendingDelete(stream)}
                    title="Delete stream"
                    aria-label="Delete stream"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

              </div>
            ))}
          </div>
        )}

      </section>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        danger
        title="Delete this stream?"
        message={pendingDelete ? `"${pendingDelete.title}" and its chat history will be permanently deleted.` : ""}
        confirmLabel="Delete stream"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <Toast toast={toast} />

    </CreatorLayout>
  );

}

export default Dashboard;
