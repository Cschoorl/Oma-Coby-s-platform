import { useMemo, useState, type DragEvent } from "react";
import { backend, type Session } from "../../data/backend";
import type { DashboardState, NeededInput, RosterShift, RosterShiftInput } from "../../types/dashboard";
import { Avatar, firstName } from "../../components/Avatar";
import { Drawer } from "../../components/Drawer";
import { Badge, Tag, Card, ConfirmPanel, Help, Notice, OLIEBOL_SVG, SectionTitle, Segmented, StatStrip, fieldLabel, formatNumber, primaryButton, secondaryButton, toast, todayIso } from "../../components/ui";
import { patches } from "../../lib/patches";
import type { Patch } from "../../lib/useDashboard";
import { dayKey } from "../../utils/staffing";
import { planningDays } from "../volunteers/availability";
import { PersonDetails, PersonHeader, TaskDot } from "../volunteers/PlanningViews";
import { DayPlanner } from "./DayPlanner";
import type { Order } from "../../types/order";
import { deliveryOrders, isDelivery, onRoster, orderPart } from "../routes/routeUtils";
import { specialsOf } from "../routes/specials";
import { effectiveCourier } from "../../utils/orderUtils";
import type { Drag, LaneDemand, Message, Planner } from "./planner";
import { LANE_NAMES, canDo, hintsFor, laneKey, lanesOn, moveShift, nameKey, newShift, people, plannedDays, rosterDays, shiftsOf, timeRange, weeksOf, type Lane, type RosterDay } from "./roster";
import { demandOn, describeDemand } from "./demand";
import { briefingText, noticeText } from "./briefing";
import { plainNote, statusLabel, statusOf, withStatus } from "./status";
import { StatusLegend, StatusMark } from "./StatusMark";
import { AutoRosterCard } from "./AutoRosterCard";
import { InformCard } from "./InformCard";
import { PLANNING } from "../../config";
import { appLink } from "../../lib/router";
import { whatsappNumber } from "../routes/routeUtils";

interface RoosterPageProps {
  state: DashboardState;
  session: Session;
  run: (change: () => Promise<unknown>, patch?: Patch) => Promise<void>;
}

/**
 * The rooster: who works when. A week as an agenda with a column per day and the shifts in the order
 * of the clock; below it the chosen day, where the planner sets how many people a shift needs and puts
 * volunteers on it. Everything is saved in the tab Rooster of the Sheet (the planning sheet).
 */
export function RoosterPage({ state, session, run }: RoosterPageProps) {
  const roster = state.roster ?? [];
  const persons = useMemo(() => people(state.volunteers), [state.volunteers]);
  const days = useMemo(() => rosterDays(roster), [roster]);
  const weeks = useMemo(() => weeksOf(days), [days]);

  // What the orders ask for, per day: couriers by the rules of the route planner, and the packing work.
  const demandByDay = useMemo(() => new Map(days.map((d) => [d.iso, demandOn(state, d.iso)])), [days, state]);

  /** People the orders of now ask for on a shift (bezorgen, inpakken). */
  const laneDemand = (lane: Lane): LaneDemand | null => {
    if (!lane.option) return null;
    const day = demandByDay.get(lane.date);
    if (lane.role === "autokoerier") {
      const d = day?.couriers[lane.part || "ochtend"];
      return d && d.needed > 0 ? { needed: d.needed, unit: ["bezorger", "bezorgers"], why: describeDemand(d) } : null;
    }
    if (lane.role === "inpakken" && day && day.packers > 0) {
      return { needed: day.packers, unit: ["inpakker", "inpakkers"], why: PLANNING.packers.peakDays.includes(lane.date) ? `${formatNumber(day.pieces)} oliebollen, drie op een topdag` : `${formatNumber(day.pieces)} oliebollen, twee per dag` };
    }
    return null;
  };
  // "Nodig" follows the orders by itself, until the planner sets a number of their own for that shift.
  const lanesByDay = useMemo(
    () =>
      new Map(
        days.map((d) => [
          d.iso,
          lanesOn(d.iso, state.agenda, roster).map((lane) => {
            const own = state.agenda.some((a) => a.date === lane.date && a.role === lane.role && (a.part || "") === lane.part && a.needed != null);
            const asked = laneDemand(lane);
            return asked && !own ? { ...lane, needed: asked.needed } : lane;
          })
        ])
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, state.agenda, roster, demandByDay]
  );

  const [picked, setPicked] = useState<string | null>(null);
  // The proposal that is open: for one day, or "alle" for every day with orders.
  const [proposal, setProposal] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [mailing, setMailing] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openName, setOpenName] = useState<string | null>(null);

  // Today when it is a season day, else the next one; after the season the last day.
  const day = days.find((d) => d.iso === picked) ?? days.find((d) => d.iso >= todayIso()) ?? days[days.length - 1];
  const week = weeks.find((w) => w.days.includes(day)) ?? weeks[0];
  const index = days.indexOf(day);

  const byName = useMemo(() => new Map(persons.map((v) => [nameKey(v.name), v])), [persons]);
  // Two people called Jan: then the week shows their full names.
  const sharedFirstNames = useMemo(() => {
    const seen = new Map<string, number>();
    for (const v of persons) seen.set(firstName(v.name).toLowerCase(), (seen.get(firstName(v.name).toLowerCase()) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([name]) => name));
  }, [persons]);

  function act(change: () => Promise<unknown>, patch: Patch) {
    setError(null);
    run(change, patch).catch((err) => setError(err instanceof Error ? err.message : "Opslaan mislukt."));
  }
  const saveMany = (shifts: RosterShiftInput[]) => {
    if (shifts.length > 0) act(() => backend.saveShifts(session, shifts), patches.rosterSave(shifts, session.name));
  };
  const save = (shift: RosterShiftInput) => saveMany([shift]);
  const removeMany = (ids: string[]) => {
    if (ids.length > 0) act(() => backend.removeShifts(session, ids), patches.rosterRemove(ids));
  };

  /** Someone stands on a shift once; a second time is a slip of the hand. */
  function taken(name: string, lane: Lane, except?: string): boolean {
    const there = roster.some((s) => s.id !== except && laneKey(s) === lane.key && nameKey(s.name) === nameKey(name));
    if (there) toast(`${name} staat al op deze dienst.`);
    return there;
  }

  function accept(e: DragEvent, key: string) {
    if (!drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (over !== key) setOver(key);
  }

  /** A message with the links that open it in WhatsApp and in the mail program. */
  function toMessage(name: string, message: string, subject: string): Message {
    const person = byName.get(nameKey(name));
    const phone = person?.phone ?? "";
    const email = person?.email ?? "";
    return {
      message,
      whatsapp: `https://wa.me/${phone ? whatsappNumber(phone) : ""}?text=${encodeURIComponent(message)}`,
      mail: email ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}` : "",
      hasPhone: Boolean(phone)
    };
  }

  const p: Planner = {
    roster,
    persons,
    person: (name) => byName.get(nameKey(name)),
    shortName: (name) => (sharedFirstNames.has(firstName(name).toLowerCase()) ? name : firstName(name)),
    lanesOn: (date) => lanesByDay.get(date) ?? [],
    drag,
    over,
    startDrag: (e: DragEvent, next: Drag) => {
      e.dataTransfer.effectAllowed = "move";
      // Firefox only starts a drag that carries data.
      e.dataTransfer.setData("text/plain", next.kind === "person" ? next.name : next.id);
      setDrag(next);
    },
    endDrag: () => {
      setDrag(null);
      setOver(null);
    },
    target: (key, onDrop) => ({
      // Both events allow the drop: Chrome decides on entering, so letting go right after entering would lose it.
      onDragEnter: (e) => accept(e, key),
      onDragOver: (e) => accept(e, key),
      onDragLeave: (e) => {
        // Moving over a child of the target is not leaving it.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === key ? null : o));
      },
      onDrop: (e) => {
        e.preventDefault();
        if (drag) onDrop(drag);
        setDrag(null);
        setOver(null);
      }
    }),
    dropOn: (lane, dropped) => {
      if (dropped.kind === "person") return p.assign(dropped.name, lane);
      const shift = roster.find((s) => s.id === dropped.id);
      if (!shift || laneKey(shift) === lane.key || taken(shift.name, lane, shift.id)) return;
      save(moveShift(shift, lane));
    },
    assign: (name, lane) => {
      if (!taken(name, lane)) save(newShift(lane, name));
    },
    save,
    saveMany,
    remove: (id) => removeMany([id]),
    setNeeded: (entries: NeededInput[]) => act(() => backend.setNeeded(session, entries), patches.needed(entries)),
    openPerson: setOpenName,
    dayDemand: (date) => demandByDay.get(date) ?? demandOn(state, date),
    dayOrders: (date) => {
      const specials = specialsOf(deliveryOrders(state, date), state.business ?? []);
      // Deliveries first, in the order of the clock; then what is picked up or goes along to a pop-up.
      const clock = (o: Order) => o.deliveryMoment?.match(/\d{1,2}[:.]\d{2}/)?.[0].padStart(5, "0") ?? o.plannedTime.padStart(5, "0");
      return state.orders
        .filter((o) => o.deliveryDate === date)
        .sort((a, b) => Number(!isDelivery(a)) - Number(!isDelivery(b)) || clock(a).localeCompare(clock(b)) || (a.locationName || a.contactPerson).localeCompare(b.locationName || b.contactPerson, "nl"))
        .map((o) => ({
          id: o.id,
          name: o.locationName || o.contactPerson || o.id,
          pieces: o.withRaisins + o.withoutRaisins,
          delivery: isDelivery(o),
          popup: o.category === "popup",
          time: o.deliveryMoment || o.plannedTime || "",
          courier: isDelivery(o) ? effectiveCourier(o, state.meta[o.id]) : "",
          special: specials.has(o.id)
        }));
    },
    demand: laneDemand,
    signedUp: (lane) => persons.filter((v) => canDo(v, lane)).length,
    couriersFromRoutes: (lane) => {
      if (lane.role !== "autokoerier") return [];
      const names: string[] = [];
      for (const o of deliveryOrders(state, lane.date)) {
        const courier = effectiveCourier(o, state.meta[o.id]).trim();
        if (!courier || names.some((n) => nameKey(n) === nameKey(courier))) continue;
        // An order without a time slot rides along in the morning (demand.ts); a shift without a dagdeel covers the day.
        if (lane.part && lane.part !== (orderPart(o) || "ochtend")) continue;
        if (!onRoster(state.roster, lane.date, courier, orderPart(o))) names.push(courier);
      }
      return names;
    },
    briefing: (name, date) => {
      const d = demandByDay.get(date);
      const message = briefingText({
        name,
        date,
        today: todayIso(),
        shifts: roster.filter((s) => s.date === date && nameKey(s.name) === nameKey(name)),
        routes: Object.values(state.routes).filter((r) => r.date === date && nameKey(r.courier) === nameKey(name)),
        courierLink: appLink(`/bezorger?naam=${encodeURIComponent(name)}&datum=${date}`),
        orders: d?.orders ?? 0,
        pieces: d?.pieces ?? 0,
        codes: state.loginCodes
      });
      return toMessage(name, message, "Je dienst bij Oma Coby's Oliebollenbar");
    },
    notice: (name, shifts) => toMessage(name, noticeText(name, shifts, state.loginCodes), "Je staat ingepland bij Oma Coby's Oliebollenbar"),
    status: statusOf,
    mark: (shifts, change) => {
      const changed: RosterShiftInput[] = [];
      for (const { by: _by, at: _at, ...shift } of shifts) {
        const note = withStatus(shift.note, change, todayIso());
        if (note !== shift.note) changed.push({ ...shift, note });
      }
      saveMany(changed);
    },
    today: todayIso(),
    mailing,
    mailNew: (only) => {
      setError(null);
      setMailing(true);
      run(async () => {
        const r = await backend.notifyPlanned(session, only?.map((s) => s.id));
        const rest = [r.noAddress.length ? `${r.noAddress.join(", ")}: geen e-mailadres` : "", r.failed.length ? `${r.failed.join(", ")}: niet gelukt` : ""].filter(Boolean).join(". ");
        toast(`${r.sent.length} ${r.sent.length === 1 ? "mail" : "mails"} verstuurd.${rest ? ` ${rest}.` : ""}`);
      })
        .catch((err) => setError(err instanceof Error ? err.message : "Mailen mislukt."))
        .finally(() => setMailing(false));
    }
  };

  // Days on which fewer people signed up for a shift than the orders of now ask for.
  const shortDays = days.filter((d) => (lanesByDay.get(d.iso) ?? []).some((lane) => (p.demand(lane)?.needed ?? 0) > p.signedUp(lane)));

  const allLanes = [...lanesByDay.values()].flat();
  const openIn = (lanes: Lane[]) => lanes.reduce((sum, lane) => sum + Math.max(0, lane.needed - roster.filter((s) => laneKey(s) === lane.key).length), 0);
  const openWeek = openIn(week.days.flatMap((d) => lanesByDay.get(d.iso) ?? []));
  const plannedPeople = new Set(roster.map((s) => nameKey(s.name))).size;
  const notPlanned = persons.filter((v) => plannedDays(roster, v.name) === 0).length;
  const notTold = new Set(roster.filter((s) => s.date >= todayIso() && statusOf(s).step === 0).map((s) => nameKey(s.name))).size;

  // What "Maak leeg" takes off: who is planned that day and has not been told yet.
  const dayOpenShifts = roster.filter((s) => s.date === day.iso && statusOf(s).step === 0);

  const openPerson = openName ? byName.get(nameKey(openName)) : undefined;
  const signupDays = useMemo(() => planningDays(state.volunteers), [state.volunteers]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <StatStrip
        items={[
          { label: "Open deze week", value: openWeek, hint: `${openIn(allLanes)} plekken in het hele seizoen` },
          { label: "Ingepland", value: roster.length, hint: `${roster.length === 1 ? "dienst" : "diensten"}, ${plannedPeople} ${plannedPeople === 1 ? "vrijwilliger" : "vrijwilligers"}${notTold ? ` · ${notTold} ${notTold === 1 ? "weet" : "weten"} nog niets` : ""}` },
          { label: "Nog in te plannen", value: notPlanned, hint: `van de ${persons.length} aanmeldingen` },
          {
            label: "Te weinig aangemeld",
            value: shortDays.length,
            hint: shortDays.length ? `${shortDays.length === 1 ? "dag" : "dagen"} waarop de bestellingen meer vragen dan er is aangemeld: ${shortDays.slice(0, 3).map((d) => `${d.weekday} ${d.day}`).join(", ")}${shortDays.length > 3 ? "…" : ""}` : "voor de bestellingen van nu zijn er op elke dag genoeg aangemeld"
          }
        ]}
      />

      <Card>
        <SectionTitle
          title={`Week van ${week.label}`}
          help="Per dag de diensten, met wie er staat tegenover wie er nodig is. Sleep een naam naar een andere dienst of dag, of klik een dag om hem hieronder te plannen."
          action={
            <Segmented
              label="Week"
              value={week.key}
              onChange={(key) => {
                const next = weeks.find((w) => w.key === key);
                if (next) setPicked((next.days.find((d) => d.iso >= todayIso()) ?? next.days[0]).iso);
              }}
              options={weeks.map((w) => [w.key, w.label] as [string, string])}
            />
          }
        />
        <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2 lg:[grid-template-columns:repeat(var(--dagen),minmax(0,1fr))]" style={{ ["--dagen" as string]: week.days.length }}>
          {week.days.map((d) => (
            <DayColumn key={d.iso} day={d} lanes={lanesByDay.get(d.iso) ?? []} selected={d === day} onPick={() => setPicked(d.iso)} p={p} />
          ))}
        </div>
        <div className="mt-4 grid gap-3 border-t border-lijn pt-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <StatusLegend />
            <button type="button" className={secondaryButton} aria-expanded={proposal === "week"} onClick={() => setProposal(proposal === "week" ? null : "week")}>
              <span className="h-5 w-5 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: OLIEBOL_SVG }} />
              Deel deze week in
            </button>
          </div>
          {proposal === "week" ? <AutoRosterCard days={days} lanes={week.days.flatMap((d) => lanesByDay.get(d.iso) ?? [])} p={p} onPickDay={setPicked} onClose={() => setProposal(null)} /> : null}
          <InformCard days={days} p={p} onPickDay={setPicked} />
        </div>
      </Card>

      {/* Between the week and the day: in view from both when a change could not be saved. */}
      {error ? <Notice tone="error">Dat is niet opgeslagen: {error.replace(/\.$/, "")}.{/opnieuw/.test(error) ? "" : " Probeer het opnieuw."}</Notice> : null}

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={fieldLabel}>Plannen</p>
            <h2 className="flex flex-wrap items-center gap-2 font-serif text-xl font-bold leading-tight text-krent">
              {day.label}
              {day.event ? <Badge tone="zacht">{day.event}</Badge> : null}
              {PLANNING.busyDays.includes(day.iso) ? <Tag tone="perzik">Topdrukte verwacht</Tag> : null}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={secondaryButton} disabled={index <= 0} onClick={() => setPicked(days[index - 1].iso)} aria-label="Vorige dag">
              ←
            </button>
            <button type="button" className={secondaryButton} disabled={index >= days.length - 1} onClick={() => setPicked(days[index + 1].iso)} aria-label="Volgende dag">
              →
            </button>
          </div>
        </div>
        {day.iso >= todayIso() ? (
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-gouwe-50 px-3 py-2.5">
            <span className="h-9 w-9 shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: OLIEBOL_SVG }} />
            <span className="mr-auto font-serif text-base font-bold text-krent">Indelen</span>
            <button type="button" className={primaryButton} onClick={() => setProposal(proposal === day.iso ? null : day.iso)} aria-expanded={proposal === day.iso}>
              Deel deze dag in
            </button>
            {dayOpenShifts.length > 0 ? (
              <button type="button" className={secondaryButton} onClick={() => setClearing(true)}>
                Maak leeg
              </button>
            ) : null}
            <Help>
              <b>Deel deze dag in</b> maakt een voorstel: zo veel bezorgers en inpakkers als de bestellingen vragen, gekozen uit wie zich aanmeldde. Wie de minste dagen kan, gaat voor; niemand staat twee keer op een dag of vaker dan die zelf wil. Er wordt niets opgeslagen tot je het voorstel overneemt, en daarna kun je nog schuiven. <b>Maak leeg</b> haalt iedereen van deze dag die nog niet is ingelicht.
            </Help>
          </div>
        ) : null}
        {clearing ? (
          <div className="mb-4">
            <ConfirmPanel
              confirmLabel="Ja, haal ze eraf"
              onCancel={() => setClearing(false)}
              onConfirm={() => {
                removeMany(dayOpenShifts.map((s) => s.id));
                setClearing(false);
                toast(`${day.label}: ${dayOpenShifts.length} ${dayOpenShifts.length === 1 ? "dienst" : "diensten"} leeggemaakt.`);
              }}
            >
              <p>
                Op <b>{day.label}</b> {dayOpenShifts.length === 1 ? "gaat" : "gaan"} <b>{dayOpenShifts.map((s) => s.name).join(", ")}</b> van het rooster. Wie al is ingelicht of definitief staat, blijft staan.
              </p>
            </ConfirmPanel>
          </div>
        ) : null}
        {proposal === day.iso ? <AutoRosterCard single days={days} lanes={lanesByDay.get(day.iso) ?? []} p={p} onPickDay={setPicked} onClose={() => setProposal(null)} /> : null}
        {/* A new day starts with closed forms and an empty search. */}
        <DayPlanner key={day.iso} day={day} lanes={lanesByDay.get(day.iso) ?? []} allLanes={allLanes} p={p} />
      </Card>

      {backend.kind === "demo" ? null : (
        <p className="text-center text-xs text-muted">Het rooster staat ook in het tabblad Rooster van de Google Sheet, met de definitieve tijden. Wat je daar wijzigt, zie je hier terug.</p>
      )}

      {openPerson ? (
        <Drawer title={openPerson.name} header={<PersonHeader v={openPerson} />} onClose={() => setOpenName(null)}>
          <PersonDetails
            v={openPerson}
            days={signupDays}
            shifts={shiftsOf(roster, openPerson.name)}
            onDay={(key) => {
              const found = days.find((d) => dayKey(d.label) === key);
              setOpenName(null);
              if (found) setPicked(found.iso);
            }}
          />
        </Drawer>
      ) : null}
    </div>
  );
}

/** How full a shift is: planned against needed. Calm on purpose: a count, and a tick when it is full. */
function Fill({ count, needed }: { count: number; needed: number }) {
  if (needed === 0 && count === 0) return <span className="shrink-0 text-[11px] text-muted">niemand nodig</span>;
  const full = count >= needed;
  return (
    <span className={`shrink-0 text-[11px] font-bold tabular-nums ${full ? "text-kerst-ink" : "text-oliebol"}`} aria-label={`${count} van ${needed} ingepland`}>
      {full ? <span className="font-serif">✓ </span> : null}
      {count}/{needed}
    </span>
  );
}

/** One day of the week as an agenda column: the shifts from early to late, with who is planned. */
function DayColumn({ day, lanes, selected, onPick, p }: { day: RosterDay; lanes: Lane[]; selected: boolean; onPick: () => void; p: Planner }) {
  return (
    <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start" aria-label={day.label}>
      <button type="button" onClick={onPick} aria-pressed={selected} className={`mb-1 flex items-baseline gap-1.5 rounded-md px-2 py-1.5 text-left ${selected ? "bg-gouwe-100" : "hover:bg-vul"}`}>
        <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{day.weekday}</span>
        <span className="font-serif text-xl font-bold leading-none tabular-nums text-krent">{day.day}</span>
        <span className="text-[11px] text-muted">{day.month.slice(0, 3)}</span>
      </button>
      {lanes.map((lane) => {
        const shifts = p.roster.filter((s) => laneKey(s) === lane.key);
        const asked = p.demand(lane)?.needed ?? 0;
        return (
          <div key={lane.key} {...p.target(lane.key, (drag) => p.dropOn(lane, drag))} className={`grid grid-cols-[minmax(0,1fr)] gap-1.5 rounded-md border-t border-lijn px-2 py-2 ${p.over === lane.key ? "bg-gouwe-50 ring-2 ring-gouwe" : ""}`}>
            <div className="flex items-start justify-between gap-1">
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-bold text-krent">
                  <TaskDot role={lane.role} />
                  <span className="truncate">{LANE_NAMES[lane.role]}</span>
                </span>
                <span className="block truncate text-[11px] tabular-nums text-muted" title={lane.location || undefined}>
                  {[lane.part, timeRange(lane.start, lane.end), lane.location].filter(Boolean).join(" · ")}
                </span>
              </span>
              <Fill count={shifts.length} needed={lane.needed} />
            </div>
            {asked > lane.needed ? <p className="-mt-1 text-[11px] font-bold text-gouwe-ink">~ bestellingen vragen {asked}</p> : null}
            {shifts.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {shifts.map((s) => (
                  <ShiftChip key={s.id} shift={s} lane={lane} onPick={onPick} p={p} />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

/** Someone on a shift, in the week: drag to another shift or day, click to open that day. */
function ShiftChip({ shift, lane, onPick, p }: { shift: RosterShift; lane: Lane; onPick: () => void; p: Planner }) {
  const hints = hintsFor(shift, p.person(shift.name), lane, p.roster, p.lanesOn(shift.date));
  const ownTime = shift.start !== lane.start || shift.end !== lane.end;
  return (
    // A span, not a button: Firefox does not start a drag on a button.
    <span
      role="button"
      tabIndex={0}
      draggable
      onDragStart={(e) => p.startDrag(e, { kind: "shift", id: shift.id })}
      onDragEnd={p.endDrag}
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick();
        }
      }}
      title={[`${shift.name}, ${shift.start}–${shift.end}`, statusLabel(p.status(shift)), plainNote(shift.note), ...hints].filter(Boolean).join(" · ")}
      className={`inline-flex max-w-full cursor-grab items-center gap-1 rounded-full bg-vul py-[2px] pl-[2px] pr-2 text-[11px] font-bold text-krent hover:bg-vul-2 active:cursor-grabbing ${
        p.drag?.kind === "shift" && p.drag.id === shift.id ? "opacity-50" : ""
      }`}
    >
      <Avatar name={shift.name} size={20} />
      <span className="truncate">{p.shortName(shift.name)}</span>
      {ownTime ? <span className="font-normal tabular-nums text-muted">{timeRange(shift.start, shift.end)}</span> : null}
      <StatusMark status={p.status(shift)} quiet />
      {hints.length ? (
        <span className="font-serif text-gouwe-ink" aria-label="met een opmerking">
          ~
        </span>
      ) : null}
    </span>
  );
}
