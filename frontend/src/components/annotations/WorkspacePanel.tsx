"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export default function WorkspacePanel({
  panelKey,
  title,
  children,
}: {
  panelKey: string;
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(`annotation-panel-${panelKey}`) === "collapsed";
  });
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    window.localStorage.setItem(
      `annotation-panel-${panelKey}`,
      collapsed ? "collapsed" : "expanded",
    );
  }, [collapsed, panelKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (expanded && !dialog.open) dialog.showModal();
    if (!expanded && dialog.open) dialog.close();
  }, [expanded]);

  return (
    <>
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-base font-semibold">{title}</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="button-secondary min-h-9 px-3 py-1.5 text-xs"
            >
              Expand
            </button>
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
              className="button-secondary min-h-9 px-3 py-1.5 text-xs"
            >
              {collapsed ? "Show" : "Collapse"}
            </button>
          </div>
        </div>
        {!collapsed && <div className="px-5 pb-5">{children}</div>}
      </section>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setExpanded(false)}
        className="m-auto w-[96vw] max-w-6xl overflow-auto rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-slate-950/60"
        style={{ maxHeight: "92vh" }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-surface p-5">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="button-secondary"
          >
            Return to workspace
          </button>
        </div>
        <div className="p-5">{children}</div>
      </dialog>
    </>
  );
}
