import { useLayoutEffect, useRef, useState } from "react";
import { LABEL_SIZE, MAX_PER_DOOS } from "../../config";
import type { DashboardState, PrintJob } from "../../types/dashboard";
import type { Order } from "../../types/order";
import { minBoxes, splitPieces, splitText, type BoxKind } from "../../utils/boxes";
import { Icon, fieldLabel, ghostButton, primaryButton, secondaryButton, textAction } from "../../components/ui";
import { DymoLabel, labelsFor, loadAutoPrint, printLabels, saveAutoPrint } from "./labels";
import { jobStatus, timeOf } from "./station";

const kindLabel: Record<BoxKind, string> = { met: "MET", zonder: "ZONDER" };
const doos = (n: number) => `${n} ${n === 1 ? "doos" : "dozen"}`;

/** "3 dozen MET (2 × 50 + 20) en 1 doos ZONDER (30)": how to split an order while packing. */
export function boxPlan(order: Pick<Order, "withRaisins" | "withoutRaisins">): string {
  return (["met", "zonder"] as const)
    .map((kind) => {
      const pieces = kind === "met" ? order.withRaisins : order.withoutRaisins;
      const split = splitPieces(pieces);
      return split.length ? `${doos(split.length)} ${kindLabel[kind]} (${splitText(split)})` : "";
    })
    .filter(Boolean)
    .join(" en ");
}

/** Sending labels to the printstation: the latest job of this order, whether the station is on, and how to send (again). */
export interface StationLink {
  job?: PrintJob;
  online: boolean;
  send: (boxes: Record<BoxKind, number>) => void;
}

/**
 * Print the box labels of one packed order. The number of boxes per kind starts at the fewest
 * that keep every box at or under MAX_PER_DOOS; the packer can add boxes when they used more.
 * With a printstation the labels go to the laptop with the DYMO; printing on this device stays possible.
 */
export function LabelPanel({ state, order, onClose, station }: { state: DashboardState; order: Order; onClose: () => void; station?: StationLink }) {
  const [counts, setCounts] = useState<Record<BoxKind, number>>({ met: minBoxes(order.withRaisins), zonder: minBoxes(order.withoutRaisins) });
  const [auto, setAuto] = useState(loadAutoPrint);
  // Sending the same labels again prints a second pile, so after a first send it asks first.
  const [confirmAgain, setConfirmAgain] = useState(false);
  const labels = labelsFor(state, order, counts);

  const rows = (["met", "zonder"] as const)
    .map((kind) => ({ kind, pieces: kind === "met" ? order.withRaisins : order.withoutRaisins }))
    .filter((r) => r.pieces > 0);

  return (
    <section className="grid gap-3 rounded-kaart bg-papier p-3.5 shadow-zwevend" aria-label="Labels printen">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-serif text-base font-bold text-krent">Labels printen</p>
        <p className="text-xs text-muted">Hooguit {MAX_PER_DOOS} per doos, MET en ZONDER apart</p>
      </div>

      <div className="grid gap-2">
        {rows.map(({ kind, pieces }) => {
          const n = counts[kind];
          const min = minBoxes(pieces);
          return (
            <div key={kind} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`w-16 ${fieldLabel}`}>{kindLabel[kind]}</span>
              <span className="inline-flex items-center rounded-md bg-vul">
                <button
                  type="button"
                  className="grid h-11 w-11 place-items-center rounded-md text-lg font-bold text-krent hover:bg-vul-2 disabled:opacity-30"
                  disabled={n <= min}
                  aria-label={`Eén doos ${kindLabel[kind]} minder`}
                  onClick={() => setCounts((c) => ({ ...c, [kind]: c[kind] - 1 }))}
                >
                  −
                </button>
                <span className="min-w-[72px] text-center text-sm font-bold tabular-nums text-krent" aria-live="polite">
                  {doos(n)}
                </span>
                <button
                  type="button"
                  className="grid h-11 w-11 place-items-center rounded-md text-lg font-bold text-krent hover:bg-vul-2 disabled:opacity-30"
                  disabled={n >= pieces}
                  aria-label={`Eén doos ${kindLabel[kind]} meer`}
                  onClick={() => setCounts((c) => ({ ...c, [kind]: c[kind] + 1 }))}
                >
                  +
                </button>
              </span>
              <span className="text-xs tabular-nums text-muted">{splitText(splitPieces(pieces, n))}</span>
            </div>
          );
        })}
      </div>

      {labels[0] ? <LabelPreview>{<DymoLabel label={labels[0]} />}</LabelPreview> : null}

      {station ? <JobStatus job={station.job} online={station.online} /> : null}

      {station && confirmAgain ? (
        <div className="grid gap-2 rounded-md bg-gouwe-50 p-3" role="alert">
          <p className="text-sm text-gouwe-ink">
            <b>Nog een keer printen?</b> Er komen dan {labels.length} {labels.length === 1 ? "label" : "labels"} extra uit de DYMO. Alleen doen als er een label kwijt of kapot is.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                setConfirmAgain(false);
                station.send(counts);
              }}
            >
              <Icon name="print" />
              Ja, print {labels.length} opnieuw
            </button>
            <button type="button" className={ghostButton} onClick={() => setConfirmAgain(false)}>
              Nee
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {station ? (
          !station.job || jobStatus(station.job) === "mislukt" ? (
            // Nothing printed yet (or it failed there): sending is the main thing to do.
            <>
              <button type="button" className={primaryButton} onClick={() => station.send(counts)}>
                <Icon name="print" />
                {station.job ? "Opnieuw naar de DYMO" : "Naar de DYMO"} · {labels.length}
              </button>
              <button type="button" className={textAction} onClick={() => void printLabels(labels)}>
                Hier printen
              </button>
              <button type="button" className={ghostButton} onClick={onClose}>
                Klaar
              </button>
            </>
          ) : (
            // Already sent (waiting or printed): done is the main thing; a second pile only on purpose.
            <>
              <button type="button" className={primaryButton} onClick={onClose}>
                Klaar
              </button>
              {jobStatus(station.job) === "gedaan" && !confirmAgain ? (
                <button type="button" className={textAction} onClick={() => setConfirmAgain(true)}>
                  Nog een keer printen
                </button>
              ) : null}
            </>
          )
        ) : (
          <>
            <button type="button" className={primaryButton} onClick={() => void printLabels(labels)}>
              <Icon name="print" />
              Print {labels.length} {labels.length === 1 ? "label" : "labels"}
            </button>
            <button type="button" className={ghostButton} onClick={onClose}>
              Klaar
            </button>
          </>
        )}
      </div>
      {station ? null : (
        <label className="flex items-center gap-2 text-xs text-krent">
          <input
            type="checkbox"
            className="h-4 w-4 accent-krent"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked);
              saveAutoPrint(e.target.checked);
            }}
          />
          Op dit apparaat meteen printen na Afronden
        </label>
      )}
      {/* Printing here is only offered while nothing went to the station yet (or it failed there). */}
      {station?.job && jobStatus(station.job) !== "mislukt" ? null : (
        <p className="text-[11px] text-muted">
          {station ? "Hier printen? " : ""}Kies in het printvenster de DYMO LabelWriter 450 met papier {LABEL_SIZE.name} ({LABEL_SIZE.heightMm} × {LABEL_SIZE.widthMm} mm, "99014 Shipping"), schaal
          100%.
        </p>
      )}
    </section>
  );
}

/** Where the labels are: on their way to the printstation, waiting for it, printed there, or failed there. */
function JobStatus({ job, online }: { job?: PrintJob; online: boolean }) {
  if (!job) {
    return online ? (
      <p className="text-xs font-bold text-kerst-ink" role="status">
        ✓ Het printstation staat aan.
      </p>
    ) : (
      <p className="text-xs text-muted" role="status">
        Het printstation staat nu niet aan. Stuur je de labels toch, dan komen ze eruit zodra het aan staat.
      </p>
    );
  }
  const boxes = job.met + job.zonder;
  const word = boxes === 1 ? "label" : "labels";
  switch (jobStatus(job)) {
    case "gedaan":
      return (
        <p className="rounded-md bg-kerst-50 px-3 py-2 text-sm font-bold text-kerst-ink" role="status">
          ✓ {boxes} {word} geprint op de DYMO om {timeOf(job.printedAt)}
        </p>
      );
    case "mislukt":
      return (
        <p className="rounded-md bg-feest-50 px-3 py-2 text-sm text-feest-ink" role="status">
          <b>! Printen mislukte op het printstation</b> ({job.error}). Stuur de labels opnieuw, of print ze hier.
        </p>
      );
    default:
      return online ? (
        <p className="flex items-center gap-2 rounded-md bg-gouwe-50 px-3 py-2 text-sm font-bold text-gouwe-ink" role="status">
          <span className="h-2 w-2 animate-pulse rounded-full bg-gouwe" aria-hidden="true" />
          {boxes} {boxes === 1 ? "label gaat" : "labels gaan"} naar de DYMO…
        </p>
      ) : (
        <p className="rounded-md bg-gouwe-50 px-3 py-2 text-sm text-gouwe-ink" role="status">
          <b>
            ~ {boxes} {word} in de wachtrij.
          </b>{" "}
          Het printstation staat nu niet aan; ze komen eruit zodra het aan staat. Haast? Print ze hier.
        </p>
      );
  }
}

/** The first label at real proportions, scaled down to fit the card. */
function LabelPreview({ children }: { children: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const mm = (n: number) => (n * 96) / 25.4;
    const fit = () => setScale(Math.min(1, el.clientWidth / mm(LABEL_SIZE.widthMm)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const heightPx = (LABEL_SIZE.heightMm * 96) / 25.4;
  return (
    <div ref={wrap} className="w-full" aria-hidden="true">
      <p className={`mb-1 ${fieldLabel}`}>Voorbeeld doos 1</p>
      {/* Absolute, so the label at full size does not push the card (and the page on a phone) wider before it is scaled. */}
      <div className="relative" style={{ height: heightPx * scale }}>
        <div className="absolute left-0 top-0 origin-top-left rounded-[3px] shadow-zacht ring-1 ring-lijn-2" style={{ transform: `scale(${scale})`, width: "max-content" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
