import { statusLabel, type ShiftStatus } from "./status";

/** Filled, without an outline: a megaphone for ingelicht, a flag for definitief. */
function Mark({ kind, className = "h-3.5 w-3.5" }: { kind: "horn" | "flag"; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 fill-current ${className}`}>
      {kind === "horn" ? (
        <>
          <path d="M3 10.2v3.6c0 .7.5 1.2 1.2 1.2H6l1.2 4.6c.1.5.6.9 1.1.9h1.300c.7 0 1.2-.7 1-1.400L9.6 15.300l7.7 3.600c.8.4 1.7-.2 1.7-1.100V6.200c0-.9-.9-1.5-1.7-1.100L9 9H4.200C3.5 9 3 9.5 3 10.200z" />
          <path d="M20.3 9.300a1 1 0 0 1 1.4.3 4.5 4.5 0 0 1 0 4.8 1 1 0 0 1-1.7-1.1 2.5 2.5 0 0 0 0-2.6 1 1 0 0 1 .3-1.400z" />
        </>
      ) : (
        <>
          <rect x="4.5" y="3" width="2.2" height="18.5" rx="1.1" />
          <path d="M8 4.500h10.300c.8 0 1.3.9.8 1.600L16.8 9.500l2.3 3.400c.5.7 0 1.6-.8 1.600H8z" />
        </>
      )}
    </svg>
  );
}

/**
 * Does this person know? A toeter once they are told that they are planned, a vlaggetje once the shift
 * is final. Nothing when they know nothing yet (`quiet`), or the words "nog niet ingelicht".
 */
export function StatusMark({ status, quiet = false, words = false }: { status: ShiftStatus; quiet?: boolean; words?: boolean }) {
  const label = statusLabel(status);
  if (status.step === 0) return quiet ? null : <span className="inline-flex items-center rounded-full bg-vul px-2.5 py-0.5 text-[11px] font-bold text-oliebol">{label}</span>;
  if (words) {
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${status.step === 2 ? "bg-kerst-50 text-kerst-ink" : "bg-gouwe-100 text-gouwe-ink"}`}>
        <Mark kind={status.step === 2 ? "flag" : "horn"} className="h-3 w-3" />
        {label}
      </span>
    );
  }
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-bold ${status.step === 2 ? "text-kerst" : "text-gouwe-ink"}`} title={label} role={words ? undefined : "img"} aria-label={words ? undefined : label}>
      <Mark kind={status.step === 2 ? "flag" : "horn"} />
      {words ? <span className={status.step === 2 ? "text-kerst-ink" : "text-krent"}>{label}</span> : null}
    </span>
  );
}

/** What the marks mean, under the week; on Routes the flag reads "definitief (route gestuurd)". */
export function StatusLegend({ final = "definitief" }: { final?: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
      <span className="inline-flex items-center gap-1">
        <span className="text-gouwe-ink"><Mark kind="horn" /></span> ingelicht
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="text-kerst"><Mark kind="flag" /></span> {final}
      </span>
      <span>geen teken: nog niet ingelicht</span>
    </p>
  );
}
