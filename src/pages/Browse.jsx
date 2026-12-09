import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, SearchX } from "lucide-react";
import AppShell from "../components/AppShell";
import CategoryIcon from "../components/CategoryIcon";
import EmptyState from "../components/EmptyState";
import StreamCard, { StreamGridSkeleton } from "../components/StreamCard";
import { apiFetch } from "../lib/api";
import { CATEGORIES } from "../lib/constants";

const REFRESH_MS = 15000;

function Browse() {

  const [searchParams, setSearchParams] = useSearchParams();

  const activeCategory = searchParams.get("category") || "All";
  const query = searchParams.get("q") || "";
  const sort = searchParams.get("sort") === "recent" ? "recent" : "viewers";

  const [searchInput, setSearchInput] = useState(query);
  const [streams, setStreams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");


  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value && value !== "All" && !(key === "sort" && value === "viewers")) next.set(key, value);
      else next.delete(key);
    });
    setSearchParams(next, { replace: true });
  };


  // Keep the box in sync when the URL query changes from elsewhere (e.g. top search).
  const [lastQuery, setLastQuery] = useState(query);
  if (query !== lastQuery) {
    setLastQuery(query);
    setSearchInput(query);
  }


  useEffect(() => {
    if (searchInput.trim() === query) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) next.set("q", searchInput.trim());
      else next.delete("q");
      setSearchParams(next, { replace: true });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, query, searchParams, setSearchParams]);


  useEffect(() => {

    const controller = new AbortController();
    const params = new URLSearchParams({ sort });
    if (query) params.set("q", query);
    if (activeCategory !== "All") params.set("category", activeCategory);

    const load = async () => {
      try {
        const data = await apiFetch(`/api/streams/live?${params}`, { signal: controller.signal });
        setStreams(data.streams);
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

  }, [query, activeCategory, sort]);


  return (
    <AppShell>
      <div className="page">

        <header className="page-head">
          <div>
            <h1>Browse</h1>
            <p className="muted">
              {loading ? "Finding live channels..." : `${streams.length} live ${streams.length === 1 ? "channel" : "channels"}`}
              {query && <> matching “{query}”</>}
            </p>
          </div>

          <div className="toolbar">
            <label className="input-icon">
              <Search size={16} />
              <input
                type="search"
                className="input"
                placeholder="Search titles or creators"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search live streams"
              />
            </label>
            <select
              className="input select"
              value={sort}
              onChange={(e) => updateParams({ sort: e.target.value })}
              aria-label="Sort streams"
            >
              <option value="viewers">Most viewers</option>
              <option value="recent">Recently started</option>
            </select>
          </div>
        </header>

        <div className="chips" role="tablist" aria-label="Categories">
          {["All", ...CATEGORIES].map((category) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === category}
              key={category}
              className={`chip-btn ${activeCategory === category ? "active" : ""}`}
              onClick={() => updateParams({ category })}
            >
              {category !== "All" && <CategoryIcon category={category} size={15} />}
              {category}
            </button>
          ))}
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <StreamGridSkeleton count={8} />
        ) : streams.length === 0 && !error ? (
          <EmptyState
            icon={SearchX}
            title="No live streams found"
            text={query || activeCategory !== "All"
              ? "Try a different search or category."
              : "Nobody is live right now — check back soon."}
          />
        ) : (
          <div className="stream-grid">
            {streams.map((s) => <StreamCard key={s.id} stream={s} />)}
          </div>
        )}

      </div>
    </AppShell>
  );

}

export default Browse;
