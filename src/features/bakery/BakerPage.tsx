import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { backend } from "../../data/backend";
import { Badge, Bollenteller, Card, EmptyState, Notice, OliebolLoader, SectionTitle, Skeleton, formatDayLabel, formatNumber, todayIso } from "../../components/ui";
import { formatChangeTime } from "../../lib/orderChanges";
import { addDays, signed } from "../../lib/bakeShare";
import { bakerDays, type BakerDay, type BakerView } from "../../lib/bakerView";

/** How often the open page asks for new counts. */
const REFRESH_MS = 60_000;
const KEY_STORE = "oma-coby-bakker";

/** The key from the link, else the one that worked last time (a bookmark or home-screen icon without the key). */
function storedKey(fromLink: string | null): string {
  if (fromLink) return fromLink;
  try {
    return localStorage.getItem(KEY_STORE) ?? "";
  } catch {
    return "";
  }
}

/** Kept only once it worked, so a wrong link never replaces a good one. */
function rememberKey(key: string) {
  try {
    localStorage.setItem(KEY_STORE, key);
  } catch {
    // Private window: the link itself keeps working.
  }
}

/** "09:00" → "9:00". */
const clock = (hhmm: string) => hhmm.replace(/^0(\d)/, "$1");

function dayTitle(date: string, today: string): string {
  if (date === today) return `Vandaag, ${formatDayLabel(date)}`;
  if (date === addDays(today, 1)) return `Morgen, ${formatDayLabel(date)}`;
  return formatDayLabel(date);
}

/**
 * Openbaar met de code uit de link: #/bakker?k=…. Voor de bakker (Mark, 21 december): per leverdag wat er
 * gebakken moet worden, hoeveel dozen, wat vroeg weg moet en wat er misschien nog bij komt. Ververst vanzelf.
 * Het vastgezette aantal blijft wat beheer op de pagina Bakkerij doorgeeft.
 */
export function BakerPage({ linkKey }: { linkKey: string | null }) {
  const key = useMemo(() => storedKey(linkKey), [linkKey]);
  const [view, setView] = useState<BakerView | null>(null);
  const [error, setError] = useState("");
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const version = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    if (!key) return;
    try {
      const next = await backend.getBakerView(key, version.current);
      rememberKey(key);
      if (next) {
        version.current = next.version;
        setView(next);
      }
      setError("");
      setCheckedAt(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [key]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    const onShow = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load]);

  const today = todayIso();
  const days = useMemo(() => (view ? bakerDays(view, today) : []), [view, today]);

  if (!key) return <Notice tone="error">Deze pagina werkt alleen met de link die je van Oma Coby kreeg. Vraag om de link.</Notice>;

  const header = (
    <div className="grid gap-1">
      <h1 className="font-serif text-2xl font-bold text-krent">Bakkersoverzicht</h1>
      <p className="text-sm text-muted">
        Per leverdag wat er gebakken moet worden. Ververst vanzelf
        {checkedAt ? `, bijgewerkt om ${checkedAt.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}` : ""}.
      </p>
    </div>
  );

  if (!view) {
    return (
      <div className="grid gap-4">
        {header}
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <>
            <Skeleton lines={4} />
            <OliebolLoader />
          </>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {header}
      {error ? <Notice tone="warning">Verversen lukte net niet, je ziet de stand van {checkedAt ? checkedAt.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) : "eerder"}. ({error})</Notice> : null}
      {days.length === 0 ? (
        <Card>
          <EmptyState title="Nog niets te bakken" text="Er staan geen bestellingen vanaf vandaag. Zodra er iets binnenkomt, zie je het hier." />
        </Card>
      ) : (
        days.map((day) => <BakerDayCard key={day.date} day={day} title={dayTitle(day.date, today)} />)
      )}
      <p className="text-xs text-muted">
        <b className="text-krent">Vastgezet</b> is het aantal dat Oma Coby je heeft doorgegeven. Komt er daarna nog iets bij of gaat er iets af, dan zie je dat hier meteen.
      </p>
    </div>
  );
}

function BakerDayCard({ day, title }: { day: BakerDay; title: string }) {
  const changed = day.diff !== null && (day.diff.withRaisins !== 0 || day.diff.withoutRaisins !== 0);
  return (
    <Card>
      <SectionTitle
        title={title}
        subtitle={`${day.orders} ${day.orders === 1 ? "bestelling" : "bestellingen"} · ${formatNumber(day.boxes)} ${day.boxes === 1 ? "doos" : "dozen"}`}
        action={!day.share ? <Badge tone="zacht">Nog niet vastgezet</Badge> : changed ? <Badge tone="probleem">Gewijzigd: {signed(day.diff!.total)}</Badge> : <Badge tone="klaar">Vastgezet</Badge>}
      />
      <Bollenteller
        cells={[
          { label: "Met", value: day.withRaisins },
          { label: "Zonder", value: day.withoutRaisins },
          { label: "Totaal", value: day.total }
        ]}
      />
      <div className="mt-3 grid gap-2.5 text-sm">
        {day.early.length ? (
          <div className="grid gap-1 rounded-kaart bg-gouwe-50 p-3">
            <p className="font-bold text-krent">Moet vroeg weg</p>
            {day.early.map((e) => (
              <p key={e.until} className="text-krent">
                Vóór {clock(e.until)} bij de klant: <b>{e.orders} {e.orders === 1 ? "bestelling" : "bestellingen"}</b>, {formatNumber(e.oliebollen)} oliebollen
              </p>
            ))}
          </div>
        ) : null}

        {day.pending.total > 0 ? (
          <div className="rounded-kaart bg-vul p-3 text-oliebol">
            <b>Nog niet zeker: +{formatNumber(day.pending.total)}</b> (met {formatNumber(day.pending.withRaisins)}, zonder {formatNumber(day.pending.withoutRaisins)}). {day.pending.requests}{" "}
            {day.pending.requests === 1 ? "aanvraag wacht" : "aanvragen wachten"} nog op bevestiging; dit telt nog niet mee in het totaal.
          </div>
        ) : null}

        {day.share ? (
          <p className="text-krent">
            <b>Vastgezet op {formatChangeTime(day.share.at)}:</b> {formatNumber(day.share.total)} (met {formatNumber(day.share.withRaisins)}, zonder {formatNumber(day.share.withoutRaisins)}).
            {changed ? (
              <span className="font-bold text-feest-ink">
                {" "}
                Sindsdien: met {signed(day.diff!.withRaisins)}, zonder {signed(day.diff!.withoutRaisins)}.
              </span>
            ) : (
              <span className="text-muted"> Sindsdien niets veranderd.</span>
            )}
          </p>
        ) : (
          <p className="text-muted">Nog niet vastgezet: dit aantal kan nog veranderen.</p>
        )}
      </div>
    </Card>
  );
}
