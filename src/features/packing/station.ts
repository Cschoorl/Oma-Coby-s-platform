import type { DashboardState, PrintJob } from "../../types/dashboard";

/*
 * The printstation: the laptop in the loods with the DYMO on USB, with the page Printstation open.
 * Phones send print jobs (state.printJobs); the station takes and prints them, and says every minute
 * that it is on (state.printStation). These helpers are shared by Inpakken and the station page.
 */

/** The station reports itself this often while it is on. */
export const HEARTBEAT_MS = 60_000;
/** After this long without a sign of life the station counts as off (two heartbeats missed, and some slack). */
export const STATION_ONLINE_MS = 150_000;

const DEVICE_KEY = "omacoby-printstation";
const WINDOW_KEY = "omacoby-printstation-venster";

/**
 * Was this window opened by the start icon or start file (?station=1)? Remembered for the window only
 * (sessionStorage), so a bookmark in the normal Chrome is still told apart after a reload there.
 */
export function startedByIcon(launchedNow: boolean): boolean {
  try {
    if (launchedNow) sessionStorage.setItem(WINDOW_KEY, "1");
    return sessionStorage.getItem(WINDOW_KEY) === "1";
  } catch {
    return launchedNow;
  }
}

export type JobStatus = "wacht" | "gedaan" | "mislukt";

/** Waiting for the station, printed there, or failed there (see PrintJob.error). */
export function jobStatus(job: PrintJob): JobStatus {
  if (job.error) return "mislukt";
  return job.printedAt ? "gedaan" : "wacht";
}

/** Is there already a request for this order that the station has not printed yet? Then a second one would print twice. */
export function waitingJob(jobs: PrintJob[] | undefined, orderId: string): PrintJob | undefined {
  return jobs?.find((j) => j.orderId === orderId && jobStatus(j) === "wacht");
}

/**
 * The same order asked for twice before the station got to it (two taps, or Afronden and then "Naar de DYMO"):
 * one of them is printed, the others are only taken off the queue.
 */
export function withoutRepeats(jobs: PrintJob[]): PrintJob[] {
  const seen = new Set<string>();
  return jobs.filter((j) => {
    const key = `${j.orderId}|${j.met}|${j.zonder}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Is this device the printstation? Remembered per device, so a reload or restart keeps it on. */
export function isStationDevice(): boolean {
  try {
    return localStorage.getItem(DEVICE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveStationDevice(on: boolean) {
  try {
    if (on) localStorage.setItem(DEVICE_KEY, "1");
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
}

/** "2026-12-30 09:12:00" (local time, as the script writes it) as a timestamp; NaN when it is not a stamp. */
export function parseStamp(stamp: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(stamp);
  if (!m) return NaN;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)).getTime();
}

/** The station gave a sign of life recently, so a label sent now comes out within seconds. */
export function stationOnline(state: Pick<DashboardState, "printStation">, now = Date.now()): boolean {
  const at = state.printStation?.at;
  if (!at) return false;
  const seen = parseStamp(at);
  return Number.isFinite(seen) && now - seen < STATION_ONLINE_MS;
}

/** A short name for this device in the status line: "Windows-laptop", "Mac", … */
export function deviceName(): string {
  const ua = navigator.userAgent;
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Windows/.test(ua)) return "Windows-laptop";
  if (/Mac/.test(ua)) return "Mac";
  if (/iPhone|iPad|Android/.test(ua)) return "telefoon";
  return "laptop";
}

/** "09:12" out of a stamp. */
export const timeOf = (stamp: string) => stamp.slice(11, 16);
