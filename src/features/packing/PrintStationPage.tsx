import { useEffect, useMemo, useRef, useState } from "react";
import { backend, type Session } from "../../data/backend";
import type { Patch } from "../../lib/useDashboard";
import type { DashboardState, PrintJob } from "../../types/dashboard";
import { Icon, Notice, cardClass, fieldLabel, secondaryButton, chipButton, toast } from "../../components/ui";
import { StationSetup } from "./StationSetup";
import { labelsFor, printLabels, type LabelData } from "./labels";

/*
 * The printstation: the laptop with the DYMO on USB keeps this page open. Packers press Afronden or
 * "Naar de DYMO" on their phone; the job goes into the Sheet, this page sees it within a few seconds,
 * takes it (so a second station never prints it twice) and prints it. In Chrome started with
 * --kiosk-printing and the DYMO as default printer, that happens without a print dialog.
 */

/** Jobs older than this when the station opens are not printed by themselves: they wait for a click. */
const CATCH_UP_MINUTES = 30;

function stampOf(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const time = (stamp: string) => stamp.slice(11, 16);
const labelWord = (n: number) => `${n} ${n === 1 ? "label" : "labels"}`;

interface PrintStationPageProps {
  state: DashboardState;
  session: Session;
  run: (change: () => Promise<unknown>, patch?: Patch) => Promise<void>;
  /** Opened through the start file (?station=1): this laptop is set up, so print straight away. */
  launched: boolean;
}

export function PrintStationPage({ state, session, run, launched }: PrintStationPageProps) {
  // Not opened through the start file: first the steps to set the laptop up, and no printing by itself.
  const [setup, setSetup] = useState(!launched);
  const [since] = useState(() => stampOf(new Date(Date.now() - CATCH_UP_MINUTES * 60_000)));
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  const busy = useRef(false);
  const jobs = state.printJobs;
  const orders = useMemo(() => new Map(state.orders.map((o) => [o.id, o])), [state.orders]);

  const labelsOf = (job: PrintJob): LabelData[] => {
    const order = orders.get(job.orderId);
    return order ? labelsFor(state, order, { met: job.met, zonder: job.zonder }) : [];
  };

  // Jobs from the Sheet (not the ones still on their way from this device), new enough to print by themselves.
  const due = (jobs ?? []).filter((j) => !j.printedAt && !j.id.startsWith("nieuw") && j.at >= since);
  const left = (jobs ?? []).filter((j) => !j.printedAt && !j.id.startsWith("nieuw") && j.at < since);
  const printed = (jobs ?? []).filter((j) => j.printedAt).slice(0, 12);
  const dueKey = due.map((j) => j.id).join(",");

  async function take(list: PrintJob[]) {
    if (busy.current || list.length === 0) return;
    busy.current = true;
    setPrinting(true);
    setError("");
    try {
      let claimed: string[] = [];
      await run(async () => {
        claimed = (
          await backend.claimPrintJobs(
            session,
            list.map((j) => j.id)
          )
        ).claimed;
      });
      const labels = list.filter((j) => claimed.includes(j.id)).flatMap(labelsOf);
      // All waiting jobs in one go: one print job for the DYMO, and Chrome allows only a few prints in a row without a click.
      if (labels.length) await printLabels(labels);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Printen lukte niet.");
    } finally {
      busy.current = false;
      setPrinting(false);
    }
  }

  useEffect(() => {
    if (!setup && dueKey) void take(due);
    // dueKey stands for `due`; the rest only changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueKey, setup]);

  // Keep the screen on: a laptop that dims and sleeps stops listening.
  useEffect(() => {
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
  }, []);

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
      flyers: false
    };
    void printLabels([label]);
    toast("Testlabel naar de printer gestuurd.");
  }

  const waitForScript = jobs ? null : (
    <Notice tone="info">De printstation werkt zodra het nieuwe Apps Script live staat. Tot die tijd print je op het apparaat zelf, via Labels printen bij een ingepakte order.</Notice>
  );

  if (setup) {
    return (
      <div className="grid gap-4">
        {waitForScript}
        <StationSetup onSkip={() => setSetup(false)} />
      </div>
    );
  }

  if (!jobs) {
    return <Notice tone="info">De printstation werkt zodra het nieuwe Apps Script live staat. Tot die tijd print je op het apparaat zelf, via Labels printen bij een ingepakte order.</Notice>;
  }

  return (
    <div className="grid gap-4">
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
          <button type="button" className={chipButton} onClick={() => setSetup(true)}>
            Instellen
          </button>
        </div>
        <p className="text-sm text-oliebol">Wat inpakkers op hun telefoon afronden of naar de DYMO sturen, komt hier vanzelf uit de printer.</p>
      </section>

      {error ? <Notice tone="error">{error}</Notice> : null}

      {left.length > 0 ? (
        <section className={`${cardClass} grid gap-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={fieldLabel}>Blijven liggen</p>
            <button type="button" className={chipButton} disabled={printing} onClick={() => void take(left)}>
              Print ze alle {left.length}
            </button>
          </div>
          <JobList jobs={left} name={(j) => orderName(orders, j)} onPrint={(j) => void take([j])} disabled={printing} />
        </section>
      ) : null}

      <section className={`${cardClass} grid gap-2`}>
        <p className={fieldLabel}>Geprint</p>
        {printed.length === 0 ? (
          <p className="text-sm text-muted">Nog niets geprint.</p>
        ) : (
          <JobList jobs={printed} name={(j) => orderName(orders, j)} onPrint={(j) => void printLabels(labelsOf(j))} again />
        )}
      </section>
    </div>
  );
}

function orderName(orders: Map<string, { locationName: string; contactPerson: string }>, job: PrintJob): string {
  const order = orders.get(job.orderId);
  return order ? order.locationName || order.contactPerson : job.orderId;
}

function JobList({ jobs, name, onPrint, again = false, disabled = false }: { jobs: PrintJob[]; name: (j: PrintJob) => string; onPrint: (j: PrintJob) => void; again?: boolean; disabled?: boolean }) {
  return (
    <ul className="grid">
      {jobs.map((job) => (
        <li key={job.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-lijn-2 py-2 last:border-0">
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-krent">{name(job)}</span>
            <span className="block text-xs text-muted">
              {labelWord(job.met + job.zonder)} · {job.by} om {time(job.at)}
              {job.printedAt ? ` · geprint ${time(job.printedAt)}` : ""}
            </span>
          </span>
          <button type="button" className={chipButton} disabled={disabled} onClick={() => onPrint(job)}>
            {again ? "Opnieuw" : "Print"}
          </button>
        </li>
      ))}
    </ul>
  );
}
