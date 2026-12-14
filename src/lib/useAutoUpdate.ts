import { useCallback, useEffect, useRef, useState } from "react";

/*
 * A page that stays open keeps running the version it was loaded with. A phone at the packing table or
 * the printstation laptop went on with old behaviour for hours after a fix was live (labels that still
 * printed at Afronden). So the page asks every minute whether there is a newer build, and loads it at a
 * quiet moment: nothing being saved, no half-typed text, nobody tapping, no label on its way to the printer.
 */

/** How often the page looks for a newer build. */
const CHECK_MS = 60_000;
/** This long without a tap or a key counts as a quiet moment. */
const QUIET_MS = 15_000;
/** After a print the page stays: the labels must have left for the printer first. */
const AFTER_PRINT_MS = 60_000;
/** A reload that did not bring the newer build (a cache in between) is not tried again within this time. */
const RETRY_MS = 10 * 60_000;
const RELOADED_KEY = "omacoby-ververst";

let lastPrint = 0;

/** Called when labels go to the printer, so the page does not reload under them. */
export function markPrint() {
  lastPrint = Date.now();
}

/** The entry script of a built page; its name changes with every build. Empty while developing. */
export function entryIn(html: string): string {
  return /<script\b[^>]*\bsrc="([^"]*\/assets\/[^"]+\.js)"/.exec(html)?.[1] ?? "";
}

function ownEntry(): string {
  const src = document.querySelector('script[type="module"][src]')?.getAttribute("src") ?? "";
  return /\/assets\/[^"]+\.js$/.test(src) ? src : "";
}

function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "range", "file", "color"].includes(target.type);
}

/** Was this build tried a moment ago, without getting it? Then the reload waits for a click. */
function triedJustNow(entry: string): boolean {
  try {
    const [tried, at] = (sessionStorage.getItem(RELOADED_KEY) ?? "").split("|");
    return tried === entry && Date.now() - Number(at) < RETRY_MS;
  } catch {
    return false;
  }
}

async function reloadFresh(entry: string) {
  try {
    sessionStorage.setItem(RELOADED_KEY, `${entry}|${Date.now()}`);
  } catch {
    // Storage blocked: at worst the page reloads once more.
  }
  try {
    // The host lets browsers keep the page for ten minutes; this puts the new one in the browser's cache first.
    await fetch(location.pathname + location.search, { cache: "reload" });
  } catch {
    // No connection: the reload shows what the browser has.
  }
  location.reload();
}

/**
 * Looks for a newer build while `enabled`, and reloads when the page is quiet. `saving` is the number of
 * clicks still on their way to the Sheet. Returns whether a newer build is waiting, and a way to load it now.
 */
export function useAutoUpdate(enabled: boolean, saving: number): { waiting: boolean; reloadNow: () => void } {
  const [found, setFound] = useState("");
  const savingRef = useRef(saving);
  savingRef.current = saving;

  useEffect(() => {
    const own = ownEntry();
    if (!enabled || !own) return;
    let newer = "";
    let lastCheck = 0;
    let checking = false;
    let lastTouch = Date.now();
    let typed = false;
    let wasSaving = false;
    let leaving = false;

    const check = async () => {
      if (checking) return;
      checking = true;
      lastCheck = Date.now();
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}?v=${Date.now()}`, { cache: "no-store" });
        const entry = response.ok ? entryIn(await response.text()) : "";
        if (entry && entry !== own) {
          newer = entry;
          setFound(entry);
        }
      } catch {
        // No connection: the next round tries again.
      } finally {
        checking = false;
      }
    };

    const quiet = () =>
      savingRef.current === 0 &&
      !typed &&
      Date.now() - lastTouch >= QUIET_MS &&
      Date.now() - lastPrint >= AFTER_PRINT_MS &&
      !document.body.classList.contains("oc-labels-printing");

    const tick = () => {
      // Typed text counts as handed in once a save went through after it.
      if (savingRef.current > 0) wasSaving = true;
      else if (wasSaving) {
        wasSaving = false;
        typed = false;
      }
      if (leaving) return;
      if (!newer) {
        if (Date.now() - lastCheck >= CHECK_MS) void check();
        return;
      }
      if (quiet() && !triedJustNow(newer)) {
        leaving = true;
        void reloadFresh(newer);
      }
    };

    const touch = () => {
      lastTouch = Date.now();
    };
    const onInput = (event: Event) => {
      if (isTextField(event.target)) typed = true;
    };
    const onRoute = () => {
      typed = false;
    };
    const onVisible = () => {
      // Back on the page (a phone out of the pocket): look straight away.
      if (!document.hidden && !newer) void check();
    };

    void check();
    const timer = window.setInterval(tick, 5_000);
    window.addEventListener("pointerdown", touch, true);
    window.addEventListener("keydown", touch, true);
    window.addEventListener("input", onInput, true);
    window.addEventListener("hashchange", onRoute);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", touch, true);
      window.removeEventListener("keydown", touch, true);
      window.removeEventListener("input", onInput, true);
      window.removeEventListener("hashchange", onRoute);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);

  const reloadNow = useCallback(() => {
    if (found) void reloadFresh(found);
  }, [found]);

  return { waiting: Boolean(found), reloadNow };
}
