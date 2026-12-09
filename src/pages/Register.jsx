import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Check } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import PasswordInput from "../components/PasswordInput";
import { apiFetch, isLoggedIn, setSession } from "../lib/api";


function passwordStrength(password) {

  let score = 0;

  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (!password) return { level: 0, label: "" };
  if (score <= 1) return { level: 1, label: "Weak" };
  if (score <= 3) return { level: 2, label: "Good" };

  return { level: 3, label: "Strong" };

}


function Register() {

  const navigate = useNavigate();

  const [form, setForm] = useState({ username: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const usernameValid = /^[A-Za-z0-9_]{3,30}$/.test(form.username);
  const strength = passwordStrength(form.password);
  const matches = form.confirmPassword && form.password === form.confirmPassword;


  const handleSubmit = async (e) => {

    e.preventDefault();
    setError("");

    if (!usernameValid) return setError("Username must be 3–30 characters: letters, numbers or underscores.");
    if (form.password.length < 6) return setError("Password must be at least 6 characters.");
    if (form.password !== form.confirmPassword) return setError("Passwords do not match.");

    setLoading(true);

    try {

      await apiFetch("/api/register", {
        method: "POST",
        body: { username: form.username.trim(), email: form.email.trim(), password: form.password },
      });

      const data = await apiFetch("/api/login", {
        method: "POST",
        body: { email: form.email.trim(), password: form.password },
      });

      setSession(data.token, data.user);
      setSuccess(true);
      setTimeout(() => navigate("/dashboard", { replace: true }), 700);

    } catch (registerError) {
      setError(registerError.message);
      setLoading(false);
    }

  };


  if (isLoggedIn() && !success) {
    return <Navigate to="/dashboard" replace />;
  }


  return (
    <AuthLayout title="Create your account" subtitle="It's free and takes less than a minute.">

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">Account created! Taking you to your dashboard...</div>}

      <form className="form" onSubmit={handleSubmit}>

        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            className="input"
            autoComplete="username"
            autoFocus
            maxLength={30}
            placeholder="your_channel"
            value={form.username}
            onChange={update}
            required
          />
          {form.username && !usernameValid ? (
            <small className="hint error">3–30 characters: letters, numbers or underscores</small>
          ) : (
            <small className="hint">This is your channel name: streamx/channel/{form.username || "you"}</small>
          )}
        </div>

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            className="input"
            type="email"
            autoComplete="email"
            maxLength={100}
            placeholder="you@example.com"
            value={form.email}
            onChange={update}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            maxLength={128}
            placeholder="At least 6 characters"
            value={form.password}
            onChange={update}
            required
          />
          {strength.level > 0 && (
            <div className={`strength level-${strength.level}`}>
              <span /><span /><span />
              <small>{strength.label}</small>
            </div>
          )}
        </div>

        <div className="field">
          <label htmlFor="confirmPassword">Confirm password</label>
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            maxLength={128}
            placeholder="Repeat your password"
            value={form.confirmPassword}
            onChange={update}
            required
          />
          {matches && <small className="hint success"><Check size={13} /> Passwords match</small>}
        </div>

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading || success}>
          {loading ? "Creating account..." : "Create account"}
        </button>

      </form>

      <p className="auth-switch">
        Already have an account? <Link to="/login">Log in</Link>
      </p>

    </AuthLayout>
  );

}

export default Register;
