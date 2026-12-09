import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Heart } from "lucide-react";
import { apiFetch, isLoggedIn } from "../lib/api";

// Follow / unfollow a channel. Parent should pass key={username}.

function FollowButton({ username, initialFollowing = false, onChange, size = "" }) {

  const navigate = useNavigate();
  const location = useLocation();

  const [following, setFollowing] = useState(initialFollowing);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {

    if (!isLoggedIn()) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    setBusy(true);

    try {
      const data = await apiFetch(`/api/channels/${encodeURIComponent(username)}/follow`, {
        method: following ? "DELETE" : "POST",
        auth: true,
      });
      setFollowing(data.following);
      onChange?.(data);
    } catch (error) {
      if (error.status === 401) navigate("/login", { state: { from: location.pathname } });
    } finally {
      setBusy(false);
    }

  };

  return (
    <button
      type="button"
      className={`btn ${following ? "btn-secondary following" : "btn-primary"} ${size}`}
      onClick={toggle}
      disabled={busy}
      aria-pressed={following}
    >
      <Heart size={16} fill={following ? "currentColor" : "none"} />
      {following ? "Following" : "Follow"}
    </button>
  );

}

export default FollowButton;
