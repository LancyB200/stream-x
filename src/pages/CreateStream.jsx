import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Globe, Link2 } from "lucide-react";
import CreatorLayout from "../components/CreatorLayout";
import StreamCard from "../components/StreamCard";
import { apiFetch, getUser } from "../lib/api";
import { CATEGORIES } from "../lib/constants";
import CategoryIcon from "../components/CategoryIcon";

const TITLE_MAX = 150;
const DESCRIPTION_MAX = 2000;

function CreateStream() {

  const navigate = useNavigate();
  const username = getUser()?.username || "you";

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState("Public");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");


  const handleSubmit = async (e) => {

    e.preventDefault();

    if (!title.trim()) return setError("Please give your stream a title.");

    setSubmitting(true);
    setError("");

    try {
      const data = await apiFetch("/api/streams", {
        method: "POST",
        auth: true,
        body: { title: title.trim(), category, description, visibility },
      });
      navigate(`/studio/${data.stream.id}`);
    } catch (err) {
      if (err.status === 401) {
        navigate("/login", { replace: true, state: { from: "/create-stream" } });
        return;
      }
      setError(err.message);
      setSubmitting(false);
    }

  };


  return (
    <CreatorLayout title="New stream">

      <div className="create-grid">

        <section className="card">

          <div className="card-head">
            <div>
              <h3>Stream details</h3>
              <p className="muted">You can change these later from the studio.</p>
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <form className="form" onSubmit={handleSubmit}>

            <div className="field">
              <div className="label-row">
                <label htmlFor="title">Title</label>
                <small className="muted">{title.length}/{TITLE_MAX}</small>
              </div>
              <input
                id="title"
                className="input"
                placeholder="What are you streaming today?"
                value={title}
                maxLength={TITLE_MAX}
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>Category</label>
              <div className="category-pick">
                {CATEGORIES.map((name) => (
                  <button
                    type="button"
                    key={name}
                    className={category === name ? "active" : ""}
                    onClick={() => setCategory(name)}
                    aria-pressed={category === name}
                  >
                    <CategoryIcon category={name} size={17} />
                    {name}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <div className="label-row">
                <label htmlFor="description">Description <span className="muted">(optional)</span></label>
                <small className="muted">{description.length}/{DESCRIPTION_MAX}</small>
              </div>
              <textarea
                id="description"
                className="input textarea"
                rows="4"
                placeholder="Tell viewers what to expect"
                value={description}
                maxLength={DESCRIPTION_MAX}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Visibility</label>
              <div className="option-cards">
                {[
                  { value: "Public", icon: Globe, title: "Public", text: "Listed on Browse and your channel" },
                  { value: "Private", icon: Link2, title: "Unlisted", text: "Only people with the link can watch" },
                ].map(({ value, icon: Icon, title: t, text }) => (
                  <label key={value} className={`option-card ${visibility === value ? "active" : ""}`}>
                    <input
                      type="radio"
                      name="visibility"
                      value={value}
                      checked={visibility === value}
                      onChange={(e) => setVisibility(e.target.value)}
                    />
                    <Icon size={20} />
                    <span>
                      <strong>{t}</strong>
                      <small>{text}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                {submitting ? "Creating..." : <>Continue to studio <ArrowRight size={17} /></>}
              </button>
            </div>

          </form>

        </section>

        <aside className="create-preview">
          <span className="eyebrow">Preview</span>
          <StreamCard
            stream={{
              id: 0,
              title: title.trim() || "Your stream title",
              category,
              creator: username,
              status: "Live",
              viewers: 0,
              startedAt: null,
              thumbnailUrl: null,
            }}
          />
          <p className="muted small">
            When you're live, a thumbnail from your camera replaces the placeholder automatically.
          </p>
        </aside>

      </div>

    </CreatorLayout>
  );

}

export default CreateStream;
