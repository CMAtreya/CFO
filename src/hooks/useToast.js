// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Toast Hook
// ═══════════════════════════════════════════════════════════════════════════════

import { useState } from 'react';

export const useToast = () => {
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type, key: Date.now() });
  };

  const hideToast = () => setToast(null);

  return { toast, showToast, hideToast };
};
