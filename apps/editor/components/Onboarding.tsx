"use client";

import { useState } from "react";
import { ONBOARDING_STORAGE_KEY } from "@/lib/onboarding";
import { Button } from "@/components/litt/button";
import { XIcon } from "@/components/litt/icons";

// The editor checks the storage key before loading this hint.
export default function Onboarding() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    } catch {
      // Storage can be read-only. Keep it dismissed for this visit.
    }
  }

  return (
    <aside aria-label="Getting started" className="editor-hint pointer-events-none litt-glass fixed left-3 top-15 z-20 flex max-w-[calc(100%-24px)] items-center gap-2 rounded-litt-control py-1 pr-1 pl-3 text-litt-small text-litt-fg">
      <span className="hint-desktop">Start with a preset, adjust the colors, then press Play.</span>
      <span className="hint-mobile">Tap Edit to choose a preset. Play fills the screen.</span>
      <Button iconOnly size="sm" className="pointer-events-auto" variant="ghost" aria-label="Dismiss hint" onClick={dismiss}>
        <XIcon />
      </Button>
    </aside>
  );
}
