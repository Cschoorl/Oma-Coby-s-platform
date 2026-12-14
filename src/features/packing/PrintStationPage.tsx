import { useEffect, useMemo, useRef, useState } from "react";
import { backend, type Session } from "../../data/backend";
import type { Patch } from "../../lib/useDashboard";
import { patches } from "../../lib/patches";
import type { DashboardState, PrintJob } from "../../types/dashboard";
import { Icon, Notice, cardClass, chipButton, fieldLabel, secondaryButton, toast } from "../../components/ui";
import { StationSetup } from "./StationSetup";
import { labelsFor, printLabels, type LabelData } from "./labels";
import { HEARTBEAT_MS, deviceName, isStationDevice, jobStatus, saveStationDevice, startedByIcon, timeOf, withoutRepeats } from "./station";

/*
 * The printstation: the laptop with the DYMO on USB keeps this page open. Packers press Afronden or
 * "Naar de DYMO" on their phone; the job goes into the Sheet, this page sees it within a few seconds,
 * takes it (so a second station never prints it twice) and prints it. In Chrome started with
 * --kiosk-printing and the DYMO as default printer, that happens without a print dialog. While it is
 * on, the station says so every minute (heartbeat), so the phones can tell whether labels will come out.
 */

/** Jobs older than this when the station is switched on are not printed by themselves: they wait for a click. */
const CATCH_UP_MINUTES = 30;

function stampOf(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const labelWord = (n: number) => `${n} ${n === 1 ? "label" : "labels"}`;

interface PrintStationPageProps {
  state: DashboardState;
  session: Session;
  run: (change: () => Promise<unknown>, patch?: Patch) => Promise<void>;
  /** Opened through the start file (?station=1): this laptop is set up, so switch on straight away. */
  launched: boolean;
}

export function PrintStationPage({ state, session, run, launched }: PrintStationPageProps) {
  // On: through the start file, or switched on here earlier. Remembered per device, so a restart keeps it on.
  const [on, setOn] = useState(() => launched || isStationDevice());
  const [showSetup, setShowSetup] = useState(false);
  // Opened in the normal browser instead of through the start icon: every label then waits for a click in the
  // print dialog, and while that dialog is open the page stands still, so the phones see the station as off.
  const [byIcon] = useState(() => startedByIcon(launched));
  const [since, setSince] = useState(() => stampOf(new Date(Date.now() - CATCH_UP_MINUTES * 60_000)));
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  // Goes up after every round of printing, so labels that arrived in the meantime are taken next.
  const [round, setRound] = useState(0);
  const busy = useRef(false);
  const jobs = state.printJobs;
  const orders = useMemo(() => new Map(state.orders.map((o) => [o.id, o])), [state.orders]);

  useEffect(() => {
    if (launched) saveStationDevice(true);
  }, [launched]);

  const labelsOf = (job: PrintJob): LabelData[] => {
    const order = orders.get(job.orderId);
    return order ? labelsFor(state, order, { met: job.met, zonder: job.zonder }) : [];
  };

  // Jobs from the Sheet (not the ones still on their way from this device): waiting, failed and printed.
  const fromSheet = (jobs ?? []).filter((j) => !j.id.startsWith("nieuw"));
  const waiting = fromSheet.filter((j) => jobStatus(j) === "wacht");
  const due = waiting.filter((j) => j.at >= since);
  const left = waiting.filter((j) => j.at < since);
  const failed = fromSheet.filter((j) => jobStatus(j) === "mislukt").slice(0, 10);
  const printed = fromSheet.filter((j) => jobStatus(j) === "gedaan").slice(0, 20);
  const dueKey = due.map((j) => j.id).join(",");
  const lastPrinted = printed.map((j) => j.printedAt).sort().pop() ?? "";

  /** Takes these jobs from the queue and prints them; a failure is written back so the phones see it. */
  async function take(list: PrintJob[]) {
    if (busy.current || list.length === 0) return;
    busy.current = true;
    setPrinting(true);
    setError("");
    let claimed: string[] = [];
    try {
      await run(async () => {
        claimed = (await backend.claimPrintJobs(session, list.map((j) => j.id))).claimed;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "De wachtrij ophalen lukte niet.");
      busy.current = false;
      setPrinting(false);
      return;
    }
    const mine = list.filter((j) => claimed.includes(j.id));
    try {
      const labels = withoutRepeats(mine).flatMap(labelsOf);
      // All waiting jobs in one go: one print job for the DYMO, and Chrome allows only a few prints in a row without a click.
      if (labels.length) await printLabels(labels);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Printen lukte niet.";
      setError(`Printen lukte niet: ${message}`);
      // The phones then see "mislukt" with the reason, and can send the labels again.
      void run(() => backend.setPrintError(session, mine.map((j) => j.id), message)).catch(() => undefined);
    } finally {
      busy.current = false;
      setPrinting(false);
      // Only after a round that took something: a round without a catch would otherwise keep asking.
      if (mine.length) setRound((n) => n + 1);
    }
  }

  /** Prints a failed job again, here; when that works, the phone sees it as printed. */
  async function retry(job: PrintJob) {
    setError("");
    try {
      await printLabels(labelsOf(job));
      await run(() => backend.setPrintError(session, [job.id], ""));
    } catch (err) {
      setError(`Printen lukte niet: ${err instanceof Error ? err.message : "onbekende fout"}`);
    }
  }

  // New jobs: print them as soon as they arrive. A job that came in while the station was printing was
  // skipped then (busy) and stayed in the queue until the next request; `round` takes it right after.
  useEffect(() => {
    if (on && dueKey) void take(due);
    // dueKey stands for `due`; the rest only changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueKey, on, round]);

  // Heartbeat: say every minute that this station is on. Not while the window is hidden, because then
  // the page does not refresh either (see useDashboard), so nothing would be printed.
  useEffect(() => {
    if (!on) return;
    const beat = () => run(() => backend.stationHeartbeat(session, deviceName())).catch(() => undefined);
    void beat();
    const id = window.setInterval(() => {
      if (!document.hidden) void beat();
    }, HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, [on, run, session]);

  // Keep the screen on: a laptop that dims and sleeps stops listening.
  useEffect(() => {
    if (!on) return;
    let lock: { release: () => Promise<void> } | null = null;
    const ask = async () => {
      try {
        lock =
          (await (
            navigator as Navigator & {
              wakeLock?: {
                request: (t: "screen") => Promise<{ release: () => Promise<void> }>;
              };
            }
          ).wakeLock?.request("screen")) ?? null;
      } catch {
        // Not allowed or not supported: the station works, the laptop must just stay awake.
      }
    };
    const onShow = () => {
      if (document.visibilityState === "visible") void ask();
    };
    void ask();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      void lock?.release().catch(() => undefined);
    };
  }, [on]);

  function switchOn() {
    saveStationDevice(true);
    setSince(stampOf(new Date(Date.now() - CATCH_UP_MINUTES * 60_000)));
    setShowSetup(false);
    setOn(true);
    toast("Printstation staat aan.");
  }

  function switchOff() {
    saveStationDevice(false);
    setOn(false);
    run(() => backend.stationOff(session), patches.stationOff()).catch(() => undefined);
  }

  function testLabel() {
    const label: LabelData = {
      box: { kind: "met", count: 25, number: 1, total: 1 },
      orderId: "TEST",
      name: "Testlabel",
      contact: "",
      address: "Staat alles recht en past het? Dan is de DYMO goed ingesteld.",
      day: "",
      moment: "",
      courier: "",
      stop: 0,
      flyers: false,
      oliebal: false
    };
    void printLabels([label]);
    toast("Testlabel naar de printer gestuurd.");
  }

  const waitForScript = jobs ? null : (
    <Notice tone="info">Het printstation werkt zodra het nieuwe Apps Script live staat. Tot die tijd print je op het apparaat zelf, via Labels printen bij een ingepakte order.</Notice>
  );

  if (!on) {
    return (
      <div className="grid gap-4">
        {waitForScript}
        <StationSetup onSwitchOn={switchOn} />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {waitForScript}
      <section className={`${cardClass} grid gap-3`} aria-live="polite">
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto flex items-center gap-3">
            <span className="relative grid h-4 w-4 place-items-center" aria-hidden="true">
              <span className="absolute h-4 w-4 animate-ping rounded-full bg-kerst/40" />
              <span className="h-3 w-3 rounded-full bg-kerst" />
            </span>
            <span className="font-serif text-xl font-bold text-krent">{printing ? "Bezig met printen…" : "Printstation staat aan"}</span>
          </p>
          <button type="button" className={secondaryButton} onClick={testLabel}>
            <Icon name="print" />
            Testlabel
          </button>
          <button type="button" className={chipButton} onClick={() => setShowSetup((s) => !s)}>
            {showSetup ? "Stappen verbergen" : "Instellen"}
          </button>
          <button type="button" className={chipButton} onClick={switchOff}>
            Zet uit
          </button>
        </div>
        <p className="text-sm text-oliebol">
          Wat inpakkers op hun telefoon afronden of naar de DYMO sturen, komt hier vanzelf uit de printer.
          {lastPrinted ? ` Laatste label om ${timeOf(lastPrinted)}.` : " Nog geen label geprint."}
        </p>
        <p className="text-xs text-muted">Laat dit venster in beeld en de laptop aan de stroom. In een tabblad op de achtergrond of met de klep dicht print het niet.</p>
      </section>

      {byIcon ? null : (
        <Notice tone="warning">
          <b>Open het printstation met het startpictogram.</b> Dit venster is je gewone browser: daar wacht elk label op een klik in het printvenster, en zolang dat openstaat valt het station stil.{" "}
          <button type="button" className="font-bold underline underline-offset-2" onClick={() => setShowSetup(true)}>
            Zo maak je het pictogram
          </button>
        </Notice>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {due.length > 0 ? (
        <section className={`${cardClass} grid gap-2`}>
          <p className={fieldLabel}>Wachtrij</p>
          <JobList jobs={due} name={(j) => orderName(orders, j)} action="Print" disabled={printing} onAction={(j) => void take([j])} />
        </section>
      ) : null}

      {left.length > 0 ? (
        <section className={`${cardClass} grid gap-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={fieldLabel}>Blijven liggen</p>
            <button type="button" className={chipButton} disabled={printing} onClick={() => void take(left)}>
              Print ze alle {left.length}
            </button>
          </div>
          <p className="text-xs text-muted">Aangevraagd voordat dit printstation aanstond (langer dan {CATCH_UP_MINUTES} minuten geleden). Die print het niet uit zichzelf, zodat er geen stapel oude labels uitrolt.</p>
          <JobList jobs={left} name={(j) => orderName(orders, j)} action="Print" disabled={printing} onAction={(j) => void take([j])} />
        </section>
      ) : null}

      {failed.length > 0 ? (
        <section className={`${cardClass} grid gap-2`}>
          <p className={fieldLabel}>Mislukt</p>
          <JobList jobs={failed} name={(j) => orderName(orders, j)} action="Opnieuw" disabled={printing} onAction={(j) => void retry(j)} />
        </section>
      ) : null}

      <section className={`${cardClass} grid gap-2`}>
        <p className={fieldLabel}>Geprint</p>
        {printed.length === 0 ? (
          <p className="text-sm text-muted">Nog niets geprint.</p>
        ) : (
          <JobList jobs={printed} name={(j) => orderName(orders, j)} action="Opnieuw" disabled={printing} onAction={(j) => void printLabels(labelsOf(j))} />
        )}
      </section>

      {showSetup ? <StationSetup onSwitchOn={switchOn} compact /> : null}
    </div>
  );
}

function orderName(orders: Map<string, { locationName: string; contactPerson: string }>, job: PrintJob): string {
  const order = orders.get(job.orderId);
  return order ? order.locationName || order.contactPerson : job.orderId;
}

function jobLine(job: PrintJob): string {
  const base = `${labelWord(job.met + job.zonder)} · ${job.by} om ${timeOf(job.at)}`;
  switch (jobStatus(job)) {
    case "gedaan":
      return `${base} · geprint ${timeOf(job.printedAt)}`;
    case "mislukt":
      return `${base} · mislukt: ${job.error}`;
    default:
      return `${base} · wacht`;
  }
}

function JobList({ jobs, name, action, onAction, disabled = false }: { jobs: PrintJob[]; name: (j: PrintJob) => string; action: string; onAction: (j: PrintJob) => void; disabled?: boolean }) {
  return (
    <ul className="grid">
      {jobs.map((job) => (
        <li key={job.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-lijn-2 py-2 last:border-0">
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-krent">{name(job)}</span>
            <span className="block text-xs text-muted">{jobLine(job)}</span>
          </span>
          <button type="button" className={chipButton} disabled={disabled} onClick={() => onAction(job)}>
            {action}
          </button>
        </li>
      ))}
    </ul>
  );
}
