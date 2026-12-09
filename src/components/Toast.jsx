import { CheckCircle2, Info, XCircle } from "lucide-react";

function Toast({ toast }) {

  if (!toast) return null;

  const Icon = toast.tone === "error" ? XCircle : toast.tone === "success" ? CheckCircle2 : Info;

  return (
    <div className={`toast toast-${toast.tone}`} role="status" key={toast.id}>
      <Icon size={17} />
      {toast.message}
    </div>
  );

}

export default Toast;
