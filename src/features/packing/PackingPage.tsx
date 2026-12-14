import { useEffect, useMemo, useRef, useState } from "react";
import { backend, type Session } from "../../data/backend";
import { isDelivery } from "../routes/routeUtils";
import type { DashboardState, PackingPart, PackingState } from "../../types/dashboard";
import { emptyPacking } from "../../types/dashboard";
import { patches } from "../../lib/patches";
import type { Patch } from "../../lib/useDashboard";
import type { CustomerType, Order } from "../../types/order";
import { OrderFilters } from "../orders/OrderFilters";
import {
  Badge,
  Bollenteller,
  ConfirmPanel,
  EmptyState,
  Icon,
  Note,
  Notice,
  ProgressBar,
  Segmented,
  Sticker,
  chipButton,
  fieldLabel,
  formatNumber,
  ghostButton,
  oudjesLine,
  pickInitialDate,
  primaryButton,
  rollOliebol,
  secondaryButton,
  textAction,
  toast
} from "../../components/ui";
import { appLink } from "../../lib/router";
import { NameTag, firstName } from "../../components/Avatar";
import { formatChangeTime } from "../../lib/orderChanges";
import { effectiveCourier, effectiveNote } from "../../utils/orderUtils";
import { minBoxes } from "../../utils/boxes";
import { byRoute, labelsFor, printLabels } from "./labels";
import { LabelPanel, boxPlan, type StationLink } from "./LabelPanel";
import { isStationDevice, jobStatus, stationOnline, waitingJob } from "./station";
import type { PrintRequest } from "../../types/dashboard";
import { PackingNotes } from "./PackingNotes";
import { PackDeadlines } from "./PackDeadlines";
import { orderDeadline, rushUntil } from "./packTimes";
import { openPackNotes } from "../../lib/packNotes";
import { DeliveryContactLine } from "../../components/DeliveryContactLine";
import { deliveryContact } from "../../lib/deliveryContact";

interface PackingPageProps {
  state: DashboardState;
  session: Session;
  run: (change: () => Promise<unknown>, patch?: Patch) => Promise<void>;
}

type Filter = "open" | "mine" | "done" | "all";
type TypeFilter = "alle" | "particulier" | "zakelijk" | "barter" | "popup";

const customerLabel: Record<CustomerType, string> = { particulier: "Particulier", zakelijk: "Zakelijk (B2B)", barter: "Barter", popup: "Pop-upvoorraad", onbekend: "Onbekend" };

function packingOf(state: DashboardState, orderId: string): PackingState {
  return state.packing[orderId] ?? emptyPacking;
}

export function PackingPage({ state, session, run }: PackingPageProps) {
  const dates = useMemo(() => Array.from(new Set(state.orders.map((o) => o.deliveryDate))).sort(), [state.orders]);
  const [date, setDate] = useState(() => pickInitialDate(dates));
  const [filter, setFilter] = useState<Filter>("open");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("alle");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The order whose label panel is open stays in the list, also when the filter would hide it now it is packed.
  const [labelOrder, setLabelsFor] = useState<string | null>(null);
  // Tabs: the orders to pack, or the changes and remarks to process.
  const [view, setView] = useState<"inpakken" | "opmerkingen">("inpakken");
  const openNotes = useMemo(() => openPackNotes(state), [state]);

  useEffect(() => {
    if (dates.length > 0 && !dates.includes(date)) setDate(pickInitialDate(dates));
  }, [dates, date]);

  // In the order they have to leave the loods; within one time the early deliveries (spoed) first.
  const dayOrders = useMemo(() => {
    const due = new Map(state.orders.filter((o) => o.deliveryDate === date).map((o) => [o, orderDeadline(state, o).time]));
    return Array.from(due.keys()).sort(
      (a, b) => due.get(a)!.localeCompare(due.get(b)!) || Number(Boolean(rushUntil(b))) - Number(Boolean(rushUntil(a))) || a.plannedTime.localeCompare(b.plannedTime)
    );
  }, [state, date]);

  const totals = useMemo(() => {
    const byType: Record<CustomerType, { met: number; zonder: number }> = {
      particulier: { met: 0, zonder: 0 },
      zakelijk: { met: 0, zonder: 0 },
      barter: { met: 0, zonder: 0 },
      popup: { met: 0, zonder: 0 },
      onbekend: { met: 0, zonder: 0 }
    };
    let packedMet = 0;
    let packedZonder = 0;
    let packedOrders = 0;
    for (const order of dayOrders) {
      byType[order.customerType].met += order.withRaisins;
      byType[order.customerType].zonder += order.withoutRaisins;
      if (packingOf(state, order.id).packedBy) {
        packedMet += order.withRaisins;
        packedZonder += order.withoutRaisins;
        packedOrders += 1;
      }
    }
    const types = Object.values(byType);
    const met = types.reduce((sum, t) => sum + t.met, 0);
    const zonder = types.reduce((sum, t) => sum + t.zonder, 0);
    return { byType, met, zonder, packedMet, packedZonder, packedOrders };
  }, [dayOrders, state]);

  const baked = state.baked[date] ?? { withRaisins: 0, withoutRaisins: 0 };
  const toBakeMet = Math.max(0, totals.met - baked.withRaisins);
  const toBakeZonder = Math.max(0, totals.zonder - baked.withoutRaisins);

  const visibleOrders = dayOrders.filter((order) => {
    const p = packingOf(state, order.id);
    if (order.id === labelOrder) return true;
    if (typeFilter !== "alle" && order.customerType !== typeFilter) return false;
    if (filter === "open") return !p.packedBy;
    if (filter === "mine") return p.claimedBy === session.name && !p.packedBy;
    if (filter === "done") return Boolean(p.packedBy);
    return true;
  });

  const typedOrders = dayOrders.filter((o) => typeFilter === "alle" || o.customerType === typeFilter);
  const dayLabels = typedOrders.reduce((sum, o) => sum + minBoxes(o.withRaisins) + minBoxes(o.withoutRaisins), 0);

  // Labels go to the printstation (the laptop with the DYMO) when the script knows it, unless this device is that laptop.
  const stationMode = state.printJobs && !isStationDevice() ? { online: stationOnline(state) } : null;

  /** The box labels of these orders, one job per order, to the printstation. */
  function sendLabels(orders: Order[], key: string) {
    const all = orders.map((o) => ({ orderId: o.id, met: minBoxes(o.withRaisins), zonder: minBoxes(o.withoutRaisins) })).filter((i) => i.met + i.zonder > 0);
    // Orders whose labels still wait for the station are not asked for again: that would print them twice.
    const items: PrintRequest[] = all.filter((i) => !waitingJob(state.printJobs, i.orderId));
    if (items.length === 0) {
      if (all.length) toast("Deze labels staan al in de wachtrij van het printstation.");
      return;
    }
    const count = items.reduce((sum, i) => sum + i.met + i.zonder, 0);
    void act(key, () => backend.requestLabels(session, items), patches.printRequest(items, session.name)).then((ok) => {
      if (ok) toast(stationMode?.online ? `${count} labels naar het printstation gestuurd.` : `${count} labels in de wachtrij; ze komen eruit zodra het printstation aan staat.`);
    });
  }

  /**
   * With a patch (claim, ticks, afronden) the change shows at once and nothing is blocked: the next
   * click can follow straight away while the Sheet saves in the background.
   */
  async function act(key: string, change: () => Promise<unknown>, patch?: Patch): Promise<boolean> {
    if (!patch) setBusy(key);
    setError(null);
    try {
      await run(change, patch);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Er ging iets mis.");
      return false;
    } finally {
      if (!patch) setBusy(null);
    }
  }

  // Baked counts are approved by beheer on the page Bakkerij; packers only see them.
  const approval = (state.bakeApprovals ?? []).find((a) => a.date === date);

  const hasTypes = totals.byType.onbekend.met + totals.byType.onbekend.zonder < totals.met + totals.zonder || totals.met + totals.zonder === 0;

  const orderedTotal = totals.met + totals.zonder;
  const packedTotal = totals.packedMet + totals.packedZonder;
  const counts = {
    open: dayOrders.filter((o) => !packingOf(state, o.id).packedBy).length,
    mine: dayOrders.filter((o) => packingOf(state, o.id).claimedBy === session.name && !packingOf(state, o.id).packedBy).length,
    done: totals.packedOrders
  };
  const allPacked = dayOrders.length > 0 && totals.packedOrders === dayOrders.length;

  // Knipoog: the moment the last order of the day is packed, a drawn oliebol rolls by.
  const lastPacked = useRef<{ date: string; packed: number } | null>(null);
  useEffect(() => {
    const prev = lastPacked.current;
    lastPacked.current = { date, packed: totals.packedOrders };
    if (prev && prev.date === date && prev.packed < dayOrders.length && allPacked) {
      rollOliebol();
      toast("Alles ingepakt. Tijd voor een bakkie.");
    }
  }, [date, totals.packedOrders, dayOrders.length, allPacked]);

  const tabs = (
    <Segmented
      label="Inpakken of opmerkingen"
      value={view}
      onChange={setView}
      options={[
        ["inpakken", "Inpakken"],
        ["opmerkingen", "Opmerkingen", openNotes]
      ]}
    />
  );

  if (view === "opmerkingen") {
    return (
      <div className="grid gap-5">
        {tabs}
        <OrderFilters selectedDate={date} availableDates={dates} onDateChange={setDate} />
        <PackingNotes state={state} session={session} run={run} date={date} />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      {tabs}
      <OrderFilters selectedDate={date} availableDates={dates} onDateChange={setDate} />

      {/* One summary: what is ordered, still to bake and already packed. */}
      <Bollenteller
        cells={[
          { label: "Met", value: totals.met, sub: <BakeLine toBake={toBakeMet} packed={totals.packedMet} /> },
          { label: "Zonder", value: totals.zonder, sub: <BakeLine toBake={toBakeZonder} packed={totals.packedZonder} /> },
          { label: "Totaal", value: orderedTotal, sub: <BakeLine toBake={toBakeMet + toBakeZonder} packed={packedTotal} /> }
        ]}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-[220px] flex-1">
          <ProgressBar label="Orders ingepakt" done={totals.packedOrders} total={dayOrders.length} />
        </div>
        {allPacked ? <Sticker tone="kerst">Alles ingepakt!</Sticker> : null}
      </div>

      {/* How much has to be ready by which time, from the routes and the bezorgmoment of this day. */}
      <PackDeadlines state={state} date={date} />

      {/* Approved on Bakkerij (beheer); read-only here. "Nog bakken" above counts down from it. */}
      <section className="grid gap-1 rounded-kaart bg-gouwe-50 p-3.5 sm:p-4" aria-label="Gebakken op deze leverdag">
        <p className="font-serif text-base font-bold text-krent">Gebakken op deze leverdag</p>
        {approval ? (
          <p className="text-sm text-krent">
            <b>
              Met {formatNumber(approval.withRaisins)} · zonder {formatNumber(approval.withoutRaisins)} · totaal {formatNumber(approval.total)}
            </b>
            <span className="text-muted">
              {" "}
              {approval.kind === "overgenomen"
                ? "(ingevuld op het oude inpakscherm, nog niet op naam goedgekeurd)"
                : `${approval.kind === "correctie" ? "gecorrigeerd" : "goedgekeurd"} door ${approval.by} om ${formatChangeTime(approval.at)}`}
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted">Nog niet goedgekeurd. Beheer keurt de gebakken aantallen goed op de pagina Bakkerij; daarna telt "nog bakken" af.</p>
        )}
      </section>

      <details className="group">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-oliebol hover:text-krent">
          Verdeling particulier / zakelijk / barter
          <span className="transition group-open:rotate-180">▾</span>
        </summary>
        <div className="mt-3 max-w-xl rounded-kaart bg-papier p-4 shadow-zacht">
          {!hasTypes ? (
            <p className="text-sm text-gouwe-ink">
              Nog geen klanttype in de Sheet (kolom <code>Type</code>).
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className={`border-b border-lijn-2 text-left ${fieldLabel}`}>
                  <th className="pb-1.5 font-bold">Type</th>
                  <th className="pb-1.5 text-right font-bold">Met</th>
                  <th className="pb-1.5 text-right font-bold">Zonder</th>
                  <th className="pb-1.5 text-right font-bold">Totaal</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {(Object.keys(totals.byType) as CustomerType[])
                  .filter((type) => type === "particulier" || type === "zakelijk" || totals.byType[type].met + totals.byType[type].zonder > 0)
                  .map((type) => {
                    const row = totals.byType[type];
                    return (
                      <tr key={type} className="border-b border-lijn last:border-0">
                        <td className="py-2">{customerLabel[type]}</td>
                        <td className="py-2 text-right">{formatNumber(row.met)}</td>
                        <td className="py-2 text-right">{formatNumber(row.zonder)}</td>
                        <td className="py-2 text-right font-bold">{formatNumber(row.met + row.zonder)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}
        </div>
      </details>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            label="Status"
            value={filter}
            onChange={setFilter}
            options={[
              ["open", "Te doen", counts.open],
              ["mine", "Mijn orders", counts.mine],
              ["done", "Klaar", counts.done],
              ["all", "Alles"]
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Klanttype"
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                ["alle", "Alle klanten"],
                ["particulier", "Particulier"],
                ["zakelijk", "Zakelijk"],
                ["barter", "Barter"],
                ["popup", "Pop-up"]
              ]}
            />
            <a className={ghostButton} href={appLink(`/pakbonnen?datum=${date}`)} target="_blank" rel="noreferrer">
              <Icon name="print" />
              Pakbonnen
            </a>
            <button
              type="button"
              className={ghostButton}
              disabled={dayLabels === 0}
              title={stationMode ? "Alle doos-labels van deze leverdag, in routevolgorde, naar het printstation" : "Alle doos-labels van deze leverdag, in routevolgorde, voor de DYMO"}
              onClick={() => (stationMode ? sendLabels(byRoute(state, typedOrders), "labels-dag") : void printLabels(byRoute(state, typedOrders).flatMap((o) => labelsFor(state, o))))}
            >
              <Icon name="print" />
              Labels ({dayLabels})
            </button>
            {state.printJobs ? (
              <span className="inline-flex items-center gap-2">
                <a className={ghostButton} href={appLink("/printstation")} target="_blank" rel="noreferrer" title="Open dit op de laptop met de DYMO">
                  Printstation
                </a>
                {stationMode ? (
                  <Badge tone={stationMode.online ? "klaar" : "aandacht"}>{stationMode.online ? "✓ aan" : "~ uit"}</Badge>
                ) : (
                  <Badge tone="klaar">✓ dit apparaat</Badge>
                )}
              </span>
            ) : null}
          </div>
        </div>

        {error ? <Notice tone="error">{error}</Notice> : null}

        <div className="grid items-start gap-3 lg:grid-cols-2">
          {visibleOrders.map((order) => (
            <PackingCard
              key={order.id}
              state={state}
              stationMode={stationMode}
              labelsOpen={labelOrder === order.id}
              onLabels={(open) => setLabelsFor(open ? order.id : null)}
              order={order}
              note={effectiveNote(order, state.meta[order.id])}
              courier={effectiveCourier(order, state.meta[order.id])}
              packing={packingOf(state, order.id)}
              session={session}
              busy={busy}
              onAct={act}
            />
          ))}
        </div>
        {visibleOrders.length === 0 ? (
          allPacked && filter === "open" ? (
            <EmptyState title="Niks meer te doen." text="Alle orders voor deze dag zijn ingepakt. Oma Coby is trots op je." />
          ) : (
            <EmptyState title="Geen orders in deze selectie." text="Kies een andere status, klanttype of leverdag." />
          )
        ) : null}
      </section>
    </div>
  );
}

/** Number field plus quick buttons; saves when you leave the field or press a button. */
/** "60 nog bakken · 120 ingepakt"; counts down visibly when the bakers fill in more. */
function BakeLine({ toBake, packed }: { toBake: number; packed: number }) {
  const [tick, setTick] = useState(0);
  const prev = useRef(toBake);
  useEffect(() => {
    if (toBake < prev.current) setTick((t) => t + 1);
    prev.current = toBake;
  }, [toBake]);
  return (
    <p className="text-muted">
      <span key={tick} className={toBake > 0 ? `font-bold text-feest-ink ${tick ? "oc-tick inline-block" : ""}` : "font-bold text-kerst-ink"}>
        {toBake > 0 ? `${formatNumber(toBake)} nog bakken` : "alles gebakken ✓"}
      </span>
      <span className="hidden sm:inline"> · </span>
      <br className="sm:hidden" />
      {formatNumber(packed)} ingepakt
    </p>
  );
}

/** The collapsed labels button says where the labels of this order are. */
function labelButtonText(station: StationLink | undefined, labelCount: number): string {
  if (!station?.job) return `Labels printen · ${labelCount}`;
  switch (jobStatus(station.job)) {
    case "gedaan":
      return "✓ Geprint op de DYMO";
    case "mislukt":
      return "! Printen mislukt · opnieuw";
    default:
      return station.online ? "Labels gaan naar de DYMO…" : "~ Labels in de wachtrij";
  }
}

interface PackingCardProps {
  state: DashboardState;
  /** Null: labels print on this device. Otherwise they go to the printstation, which is on or not. */
  stationMode: { online: boolean } | null;
  labelsOpen: boolean;
  onLabels: (open: boolean) => void;
  order: Order;
  note: string;
  courier: string;
  packing: PackingState;
  session: Session;
  busy: string | null;
  onAct: (key: string, change: () => Promise<unknown>, patch?: Patch) => Promise<boolean>;
}

function PackingCard({ state, stationMode, labelsOpen, onLabels, order, note, courier, packing, session, busy, onAct }: PackingCardProps) {
  const [askReopen, setAskReopen] = useState(false);
  const [justDone, setJustDone] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  // Clicks show at once (see useDashboard); the Sheet confirms them in the background.
  const view = packing;
  const mine = packing.claimedBy === session.name;
  const claimedByOther = Boolean(packing.claimedBy) && !mine;
  const done = Boolean(packing.packedBy);
  const allChecked = view.met && view.zonder && view.totaal;
  const isBusy = busy?.startsWith(order.id) ?? false;
  const flyers = /^ja/i.test(order.flyers ?? "");
  const labelCount = minBoxes(order.withRaisins) + minBoxes(order.withoutRaisins);
  // With a printstation (laptop with the DYMO) the labels go there; otherwise they print on this device.
  const station: StationLink | undefined = stationMode
    ? {
        job: state.printJobs?.find((j) => j.orderId === order.id),
        online: stationMode.online,
        send: (boxes) => {
          // Two taps, or Afronden and then "Naar de DYMO": the first request is still waiting, so this one is not sent.
          if (waitingJob(state.printJobs, order.id)) return;
          const items: PrintRequest[] = [{ orderId: order.id, ...boxes }];
          void onAct(`${order.id}-labels`, () => backend.requestLabels(session, items), patches.printRequest(items, session.name));
        }
      }
    : undefined;

  const parts: Array<{ part: PackingPart; label: string; count: number }> = [
    { part: "met", label: "Met", count: order.withRaisins },
    { part: "zonder", label: "Zonder", count: order.withoutRaisins },
    { part: "totaal", label: "Totaal", count: order.withRaisins + order.withoutRaisins }
  ];

  function toggle(part: PackingPart, value: boolean) {
    void onAct(`${order.id}-${part}`, () => backend.checkPart(session, order.id, part, value), patches.checkPart(order.id, part, value));
  }

  const due = orderDeadline(state, order).time;
  const rush = done ? "" : rushUntil(order);
  const meta = [
    order.fulfilment === "afhalen" ? `Afhalen${order.pickupLocation ? ` · ${order.pickupLocation}` : ""}` : courier ? `Bezorger: ${courier}` : "Bezorger nog niet ingedeeld",
    order.plannedTime,
    !done && due ? `klaar vóór ${due}` : "",
    flyers ? "met flyers" : ""
  ].filter(Boolean);

  const badges = [
    rush ? <Badge key="spoed" tone="probleem">! Spoed · vóór {rush} bij de klant</Badge> : null,
    order.customerType === "zakelijk" ? <Badge key="soort" tone="zacht">Zakelijk</Badge> : null,
    order.customerType === "barter" ? <Badge key="soort" tone="zacht">Barter</Badge> : null,
    order.customerType === "popup" ? <Badge key="soort" tone="aandacht">Pop-upvoorraad</Badge> : null,
    mine && !done ? <NameTag key="wie" name={session.name} mine short /> : claimedByOther && !done ? <NameTag key="wie" name={packing.claimedBy} short suffix="is bezig" /> : null
  ].filter(Boolean);

  // Afronden only opens the label panel; nothing prints until the packer presses the print button there.
  async function complete() {
    const pieces = order.withRaisins + order.withoutRaisins;
    setJustDone(true);
    onLabels(true);
    toast(`Ingepakt! ${oudjesLine(pieces)}`);
    if (!(await onAct(`${order.id}-complete`, () => backend.complete(session, order.id), patches.complete(order.id, session.name)))) setJustDone(false);
  }

  return (
    <article
      // minmax(0, 1fr) and min-w-0: on a phone the card stays as wide as the screen, also with the room for the sticker.
      className={`relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-kaart p-4 transition ${
        done ? "bg-transparent" : mine ? "bg-gouwe-50 shadow-zacht ring-1 ring-gouwe/70" : "bg-papier shadow-zacht"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {/* On a phone the whole name shows; beside the "Ingepakt!" sticker it keeps clear of it. */}
          <p className={`break-words font-bold sm:truncate ${done ? "pr-36 text-muted sm:pr-0" : "text-krent"}`}>{order.locationName || order.contactPerson}</p>
          {/* On a phone the badges get their own line under the name: beside it they squeezed the name and the contact into a strip. */}
          {badges.length ? <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:hidden">{badges}</div> : null}
          <p className="mt-0.5 text-xs text-muted max-sm:mt-1.5">{meta.join(" · ")}</p>
          {order.category !== "popup" || isDelivery(order) ? <DeliveryContactLine className="mt-1" contact={deliveryContact(order, state.meta[order.id])} /> : null}
        </div>
        {/* Room for the "Ingepakt!" sticker, so it does not cover the badges. */}
        <div className={`hidden shrink-0 flex-wrap items-center justify-end gap-1.5 sm:flex ${done ? "pr-36" : ""}`}>{badges}</div>
      </div>
      {done ? <Sticker tone="kerst" slap={justDone} className="pointer-events-none absolute -top-3 right-3">Ingepakt!</Sticker> : null}

      {note ? (
        // Two lines, and the whole remark with a tap: on a phone there is no hovering to read the rest.
        <button type="button" className="text-left" aria-expanded={noteOpen} title={noteOpen ? undefined : note} onClick={() => setNoteOpen((open) => !open)}>
          <Note className={noteOpen ? "" : "line-clamp-2"}>{note}</Note>
        </button>
      ) : null}
      {/* Not an oliebol: the Christmas ornament that comes with Danspartner and up. Easy to forget, so it stands on the card. */}
      {order.oliebal ? (
        <Note label="Erbij">
          <b>1 Oma Coby's Oliebal</b> (de kerstbal){order.packageName ? `, hoort bij ${order.packageName}` : ""}. Leg hem in doos 1.
        </Note>
      ) : null}

      <div className={`grid grid-cols-3 gap-1.5 ${done ? "opacity-55" : ""}`}>
        {parts.map(({ part, label, count }) => {
          const checked = view[part];
          // TOTAAL stays locked until MET and ZONDER are both ticked.
          const locked = part === "totaal" && !(view.met && view.zonder);
          const disabled = !mine || done || isBusy || (locked && !checked);
          return (
            <button
              key={part}
              type="button"
              role="checkbox"
              aria-checked={checked}
              aria-label={`${label.toUpperCase()} afgevinkt`}
              disabled={disabled}
              onClick={() => toggle(part, !checked)}
              className={`flex min-h-[72px] flex-col items-center justify-center rounded-lg border px-2 py-2 transition active:scale-[0.97] ${
                checked
                  ? "border-transparent bg-kerst-50 text-kerst-ink"
                  : locked && mine && !done
                    ? "border-dashed border-lijn-2 bg-transparent text-muted"
                    : mine && !done
                      ? "border-transparent bg-vul text-krent hover:bg-vul-2"
                      : "border-transparent bg-vul text-krent"
              } ${disabled ? "cursor-not-allowed" : ""}`}
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.14em]">
                {checked ? "✓ " : ""}
                {label}
              </span>
              <span className="font-serif text-2xl font-bold tabular-nums">{count}</span>
              {locked && mine && !done ? <span className="text-[10px] text-muted">na met + zonder</span> : null}
            </button>
          );
        })}
      </div>

      {!done ? <p className="-mt-1 text-xs text-muted">Verdeel in {boxPlan(order)}.</p> : null}

      {done ? (
        askReopen ? (
          <ConfirmPanel
            confirmLabel="Heropenen"
            busy={isBusy}
            onCancel={() => setAskReopen(false)}
            onConfirm={() => {
              setAskReopen(false);
              setJustDone(false);
              void onAct(`${order.id}-reopen`, () => backend.reopen(session, order.id), patches.reopen(order.id, session.name));
            }}
          >
            <p>Deze order heropenen om iets aan te passen? Hij komt dan op jouw naam te staan.</p>
          </ConfirmPanel>
        ) : (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                Ingepakt door <NameTag name={packing.packedBy} mine={packing.packedBy === session.name} /> {packing.packedAt.slice(11, 16) || packing.packedAt}
              </p>
              <button type="button" className={chipButton} disabled={isBusy} onClick={() => setAskReopen(true)}>
                Heropenen
              </button>
            </div>
            {labelsOpen ? (
              <LabelPanel state={state} order={order} station={station} onClose={() => onLabels(false)} />
            ) : (
              <button type="button" className={`${secondaryButton} w-full sm:w-auto sm:justify-self-start`} onClick={() => onLabels(true)}>
                <Icon name="print" />
                {labelButtonText(station, labelCount)}
              </button>
            )}
          </div>
        )
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {!packing.claimedBy ? (
            <button type="button" className={`${primaryButton} w-full sm:w-auto`} disabled={isBusy} onClick={() => void onAct(`${order.id}-claim`, () => backend.claim(session, order.id), patches.claim(order.id, session.name))}>
              Ik pak deze order
            </button>
          ) : null}
          {mine ? (
            <>
              <button type="button" className={primaryButton} disabled={!allChecked || isBusy} onClick={() => void complete()}>
                Afronden
              </button>
              <button type="button" className={ghostButton} disabled={isBusy} onClick={() => void onAct(`${order.id}-release`, () => backend.release(session, order.id), patches.release(order.id))}>
                Vrijgeven
              </button>
            </>
          ) : null}
          {claimedByOther ? <p className="text-xs text-muted">{firstName(packing.claimedBy)} pakt deze in.</p> : null}
          {claimedByOther && session.role === "beheer" ? (
            <button type="button" className={textAction} disabled={isBusy} onClick={() => void onAct(`${order.id}-release`, () => backend.release(session, order.id), patches.release(order.id))}>
              Vrijgeven (beheer)
            </button>
          ) : null}
        </div>
      )}
    </article>
  );
}
