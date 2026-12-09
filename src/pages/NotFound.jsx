import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import AppShell from "../components/AppShell";
import EmptyState from "../components/EmptyState";

function NotFound() {
  return (
    <AppShell>
      <div className="page">
        <EmptyState icon={Compass} title="Page not found" text="The page you're looking for doesn't exist or was moved.">
          <Link to="/" className="btn btn-primary">Go home</Link>
        </EmptyState>
      </div>
    </AppShell>
  );
}

export default NotFound;
