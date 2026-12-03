"use client";

import { useRef, useState } from "react";

export type EvidenceSelection = {
  text: string;
  start: number;
  end: number;
};

export default function TranscriptPanel({
  transcript,
  itemText,
  audioLink,
  evidenceSpan,
  evidenceStart,
  evidenceEnd,
  onUseEvidence,
}: {
  transcript: string;
  itemText: string | null;
  audioLink: string | null;
  evidenceSpan: string;
  evidenceStart: number | null;
  evidenceEnd: number | null;
  onUseEvidence: (selection: EvidenceSelection) => void;
}) {
  const transcriptRef = useRef<HTMLParagraphElement>(null);
  const [selection, setSelection] = useState<EvidenceSelection | null>(null);
  const highlightedStart =
    evidenceStart !== null &&
    evidenceEnd !== null &&
    Array.from(transcript).slice(evidenceStart, evidenceEnd).join("") ===
      evidenceSpan
      ? Array.from(transcript).slice(0, evidenceStart).join("").length
      : evidenceSpan
        ? transcript.indexOf(evidenceSpan)
        : -1;
  const highlightedEnd =
    highlightedStart >= 0 ? highlightedStart + evidenceSpan.length : -1;

  function captureSelection() {
    const selected = window.getSelection();
    if (
      !selected ||
      selected.isCollapsed ||
      !transcriptRef.current ||
      selected.rangeCount === 0
    ) {
      setSelection(null);
      return;
    }

    const range = selected.getRangeAt(0);
    const root = transcriptRef.current;
    if (
      !root.contains(range.startContainer) ||
      !root.contains(range.endContainer)
    ) {
      setSelection(null);
      return;
    }

    const text = selected.toString();
    if (!text.trim()) {
      setSelection(null);
      return;
    }
    const startRange = document.createRange();
    startRange.selectNodeContents(root);
    startRange.setEnd(range.startContainer, range.startOffset);
    const endRange = document.createRange();
    endRange.selectNodeContents(root);
    endRange.setEnd(range.endContainer, range.endOffset);
    const rawStart = startRange.toString().length;
    const rawEnd = endRange.toString().length;
    const normalizedText = text.trim();
    const leadingWhitespace = text.length - text.trimStart().length;
    const trailingWhitespace = text.length - text.trimEnd().length;
    const startUtf16 = rawStart + leadingWhitespace;
    const endUtf16 = rawEnd - trailingWhitespace;
    setSelection({
      text: normalizedText,
      start: Array.from(transcript.slice(0, startUtf16)).length,
      end: Array.from(transcript.slice(0, endUtf16)).length,
    });
  }

  return (
    <div className="min-h-64 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Source text is read-only
        </span>
      </div>

      {itemText && (
        <div className="mb-4 rounded-xl bg-surface-muted p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Prompt
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{itemText}</p>
        </div>
      )}
      <p
        ref={transcriptRef}
        onMouseUp={captureSelection}
        onKeyUp={captureSelection}
        className="whitespace-pre-wrap text-sm leading-7 text-slate-700 dark:text-slate-300"
      >
        {highlightedStart >= 0 ? (
          <>
            {transcript.slice(0, highlightedStart)}
            <mark className="rounded bg-amber-200 px-0.5 text-slate-950 dark:bg-amber-300">
              {transcript.slice(highlightedStart, highlightedEnd)}
            </mark>
            {transcript.slice(highlightedEnd)}
          </>
        ) : (
          transcript
        )}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p aria-live="polite" className="min-w-0 flex-1 text-xs text-slate-500">
          {selection
            ? `Selected: “${selection.text}”`
            : evidenceSpan
              ? "The current evidence span is highlighted in the transcript."
              : "Select transcript text to use it as evidence."}
        </p>
        <button
          type="button"
          disabled={!selection}
          onClick={() => {
            if (selection) {
              onUseEvidence(selection);
              setSelection(null);
            }
          }}
          className="button-secondary min-h-9 px-3 py-1.5 text-xs"
        >
          Use selection as evidence
        </button>
      </div>

      {audioLink && (
        <div className="border-t border-border pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Audio
          </p>
          <audio controls preload="none" className="w-full" src={audioLink}>
            Your browser does not support audio playback.
          </audio>
        </div>
      )}
    </div>
  );
}
