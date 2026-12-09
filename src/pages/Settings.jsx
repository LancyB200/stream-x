import { useEffect, useState } from "react";
import { ShieldOff, UserRound, KeyRound, Ban } from "lucide-react";
import Avatar from "../components/Avatar";
import CreatorLayout from "../components/CreatorLayout";
import PasswordInput from "../components/PasswordInput";
import Toast from "../components/Toast";
import { apiFetch } from "../lib/api";
import { formatClock, formatDate } from "../lib/format";
import { useToast } from "../lib/useToast";

const BIO_MAX = 300;

function Settings() {

  const [profile, setProfile] = useState(null);
  const [bio, setBio] = useState("");
  const [savingBio, setSavingBio] = useState(false);

  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const [bans, setBans] = useState([]);
  const [toast, showToast] = useToast();


  useEffect(() => {

    const controller = new AbortController();

    Promise.all([
      apiFetch("/api/me", { auth: true, signal: controller.signal }),
      apiFetch("/api/me/bans", { auth: true, signal: controller.signal }),
    ])
      .then(([me, banData]) => {
        setProfile(me.user);
        setBio(me.user.bio || "");
        setBans(banData.bans);
      })
      .catch((err) => {
        if (err.name !== "AbortError") showToast(err.message, "error");
      });

    return () => controller.abort();

  }, [showToast]);


  const saveBio = async (e) => {
    e.preventDefault();
    setSavingBio(true);
    try {
      const data = await apiFetch("/api/me", { method: "PATCH", auth: true, body: { bio } });
      setProfile((p) => ({ ...p, bio: data.bio }));
      showToast("Profile saved", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingBio(false);
    }
  };


  const changePassword = async (e) => {

    e.preventDefault();
    setPasswordError("");

    if (passwords.next.length < 6) return setPasswordError("New password must be at least 6 characters.");
    if (passwords.next !== passwords.confirm) return setPasswordError("New passwords do not match.");

    setSavingPassword(true);

    try {
      await apiFetch("/api/me/password", {
        method: "POST",
        auth: true,
        body: { currentPassword: passwords.current, newPassword: passwords.next },
      });
      setPasswords({ current: "", next: "", confirm: "" });
      showToast("Password changed", "success");
    } catch (err) {
      setPasswordError(err.message);
    } finally {
      setSavingPassword(false);
    }

  };


  const unban = async (ban) => {
    try {
      await apiFetch(`/api/me/bans/${ban.userId}`, { method: "DELETE", auth: true });
      setBans((list) => list.filter((b) => b.userId !== ban.userId));
      showToast(`${ban.username} can chat again`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  };


  return (
    <CreatorLayout title="Settings">

      <div className="settings-grid">

        <section className="card">
          <div className="card-head">
            <div>
              <h3><UserRound size={18} /> Profile</h3>
              <p className="muted">Shown on your channel page and stream pages.</p>
            </div>
          </div>

          {profile && (
            <div className="profile-row">
              <Avatar name={profile.username} size="lg" />
              <div>
                <strong>{profile.username}</strong>
                <small className="muted">{profile.email} · joined {formatDate(profile.createdAt)}</small>
              </div>
            </div>
          )}

          <form className="form" onSubmit={saveBio}>
            <div className="field">
              <div className="label-row">
                <label htmlFor="bio">Bio</label>
                <small className="muted">{bio.length}/{BIO_MAX}</small>
              </div>
              <textarea
                id="bio"
                className="input textarea"
                rows="4"
                maxLength={BIO_MAX}
                placeholder="Tell viewers what your channel is about"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={savingBio || !profile || bio === (profile.bio || "")}>
                {savingBio ? "Saving..." : "Save profile"}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h3><KeyRound size={18} /> Password</h3>
              <p className="muted">Use at least 8 characters with a mix of letters and numbers.</p>
            </div>
          </div>

          {passwordError && <div className="alert alert-error">{passwordError}</div>}

          <form className="form" onSubmit={changePassword}>
            <div className="field">
              <label htmlFor="current">Current password</label>
              <PasswordInput id="current" autoComplete="current-password" value={passwords.current}
                onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="next">New password</label>
              <PasswordInput id="next" autoComplete="new-password" maxLength={128} value={passwords.next}
                onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="confirm">Confirm new password</label>
              <PasswordInput id="confirm" autoComplete="new-password" maxLength={128} value={passwords.confirm}
                onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} required />
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={savingPassword}>
                {savingPassword ? "Updating..." : "Change password"}
              </button>
            </div>
          </form>
        </section>

        <section className="card span-2">
          <div className="card-head">
            <div>
              <h3><Ban size={18} /> Chat moderation</h3>
              <p className="muted">People who are timed out or banned from chatting on your channel.</p>
            </div>
          </div>

          {bans.length === 0 ? (
            <p className="muted pad center"><ShieldOff size={16} /> Nobody is banned or timed out.</p>
          ) : (
            <div className="rows">
              {bans.map((ban) => (
                <div className="row" key={ban.userId}>
                  <Avatar name={ban.username} size="sm" />
                  <div className="row-main">
                    <strong>{ban.username}</strong>
                    <small className="muted">
                      {ban.expiresAt ? `Timed out until ${formatClock(ban.expiresAt)}` : "Permanently banned"}
                    </small>
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => unban(ban)}>
                    {ban.expiresAt ? "Remove timeout" : "Unban"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>

      <Toast toast={toast} />

    </CreatorLayout>
  );

}

export default Settings;
