import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import PasswordInput from "../components/PasswordInput";
import { apiFetch, isLoggedIn, setSession } from "../lib/api";

function Login() {

  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {

    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await apiFetch("/api/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      setSession(data.token, data.user);
      navigate(redirectTo, { replace: true });
    } catch (loginError) {
      setError(loginError.message);
      setLoading(false);
    }

  };

  if (isLoggedIn()) {
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to watch, chat and stream.">

      {error && <div className="alert alert-error">{error}</div>}

      <form className="form" onSubmit={handleSubmit}>

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            autoFocus
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
          {loading ? "Logging in..." : "Log in"}
        </button>

      </form>

      <p className="auth-switch">
        New to StreamX? <Link to="/register" state={location.state}>Create an account</Link>
      </p>

    </AuthLayout>
  );

}

export default Login;
