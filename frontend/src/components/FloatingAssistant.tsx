"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Bot, X } from "lucide-react";
import { AssistantChat } from "@/components/AssistantChat";

/** Compact bottom-right AI dock launcher & small-box interactive assistant drawer. */
export function FloatingAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Full-page /assistant already displays the full chat and map workbench.
  if (pathname === "/assistant") return null;

  function openAssistant() {
    setHasOpened(true);
    setOpen(true);
  }

  function toggle() {
    if (!open) openAssistant();
    else setOpen(false);
  }

  return (
    <>
      {hasOpened && (
        <div
          className={`assistant-popup-dialog ${expanded ? "is-expanded" : ""} ${open ? "is-open" : ""}`}
          role="dialog"
          aria-label="AI Carbon Assistant"
          aria-hidden={!open}
        >
          <AssistantChat
            variant="popup"
            expanded={expanded}
            onToggleExpand={() => setExpanded((v) => !v)}
            onClose={() => setOpen(false)}
          />
        </div>
      )}

      <div className={`assistant-fab-wrap ${open ? "is-open" : ""}`}>
        <button
          type="button"
          className={`assistant-dock-btn ${open ? "is-open" : ""}`}
          onClick={toggle}
          aria-label={open ? "Close AI Carbon Assistant" : "Open AI Carbon Assistant"}
          aria-expanded={open}
          title="AI Carbon Assistant"
        >
          <span className="assistant-dock-icon">
            {open ? <X size={17} /> : <Bot size={17} />}
          </span>
          <span className="assistant-dock-label">
            {open ? "Close AI" : "Ask Carbon AI"}
          </span>
        </button>
      </div>
    </>
  );
}
