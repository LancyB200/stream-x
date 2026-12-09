import { useCallback, useEffect, useState } from "react";

// Tiny toast state: const [toast, showToast] = useToast();
export function useToast(duration = 2600) {

  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), duration);
    return () => clearTimeout(timer);
  }, [toast, duration]);

  const show = useCallback((message, tone = "default") => {
    setToast({ message, tone, id: Date.now() });
  }, []);

  return [toast, show];

}
