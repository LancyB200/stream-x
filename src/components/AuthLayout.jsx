import { MessageSquare, Radio, ShieldCheck, Users } from "lucide-react";
import Logo from "./Logo";

const FEATURES = [
  { icon: Radio, title: "Go live from your browser", text: "Camera or screen, no extra software." },
  { icon: MessageSquare, title: "Real-time chat", text: "Reactions, mentions and moderation tools." },
  { icon: Users, title: "Grow your audience", text: "Followers see when you're live." },
  { icon: ShieldCheck, title: "You're in control", text: "Unlisted streams, slow mode, bans." },
];

function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth">

      <aside className="auth-art">
        <Logo />
        <div className="auth-art-body">
          <h2>Where creators<br /><span className="gradient-text">go live.</span></h2>
          <ul>
            {FEATURES.map(({ icon: Icon, title: t, text }) => (
              <li key={t}>
                <span className="auth-feature-icon"><Icon size={18} /></span>
                <div>
                  <strong>{t}</strong>
                  <small>{text}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <small className="auth-art-foot">© {new Date().getFullYear()} StreamX</small>
      </aside>

      <main className="auth-panel">
        <div className="auth-box">
          <div className="auth-mobile-logo"><Logo /></div>
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
          {children}
        </div>
      </main>

    </div>
  );
}

export default AuthLayout;
