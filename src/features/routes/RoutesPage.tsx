import { boxCount } from "../../utils/boxes";
import { Fragment, useEffect, useMemo, useState } from "react";
import { backend, type Session } from "../../data/backend";
import type { DashboardState } from "../../types/dashboard";
import { OrderFilters } from "../orders/OrderFilters";
import { Badge, Card, Segmented, Tag, CopyButton, EmptyState, Icon, Notice, OliebolLoader, SectionTitle, StatStrip, fieldLabel, formatDayLabel, formatNumber, ghostButton, inputClass, pickInitialDate, primaryButton, secondaryButton, toast, todayIso } from "../../components/ui";
import { Avatar } from "../../components/Avatar";
import { mapsRouteUrlForOrders, stopAddress } from "../../utils/orderUtils";
import { appLink } from "../../lib/router";
import { courierCandidates, courierRuns, couriersOn, defaultStart, deliveryOrders, findVolunteer, onRoster, rosterCouriers, formatTravelTime, homeAddress, isBikeRoute, isRouteStale, orderPart, orderedStops, runRoute, signedUpOn, toMinutes, whatsappNumber } from "./routeUtils";
import { loginLines } from "../../lib/loginText";
import { PLANNING, BUSINESS_ORIGIN } from "../../config";
import { AutoPlanCard } from "./AutoPlanCard";
import { deadline, earlierStart, isEarly, lateBy, specialsOf, type SpecialReason } from "./specials";
import { effectiveCourier } from "../../utils/orderUtils";
import type { Order } from "../../types/order";
import { DeliveryContactLine } from "../../components/DeliveryContactLine";
import { deliveryContact } from "../../lib/deliveryContact";
import type { Patch } from "../../lib/useDashboard";
import type { RosterShiftInput } from "../../types/dashboard";
import { patches } from "../../lib/patches";
import { laneLabel, timeRange } from "../rooster/roster";
import { leastStatus, type Via } from "../rooster/status";
import { StatusLegend, StatusMark } from "../rooster/StatusMark";
import { courierShifts, missingShift, routeSentShifts } from "./rosterSync";

interface RoutesPageProps {
  state: DashboardState;
  session: Session;
  run: (change: () => Promise<unknown>, patch?: Patch) => Promise<void>;
  isDemo: boolean;
}

export function RoutesPage({ state, session, run, isDemo }: RoutesPageProps) {
  const dates = useMemo(() => Array.from(new Set(state.orders.map((o) => o.deliveryDate))).sort(), [state.orders]);
  const [date, setDate] = useState(() => pickInitialDate(dates));
  const [busy, setBusy] = useState<string | null>(null);
  // One flag for the whole run, so the loader does not restart between couriers.
  const [computingAll, setComputingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Per trip ("courier|dagdeel"): the departure chosen on this page.
  const [startTimes, setStartTimes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (dates.length > 0 && !dates.includes(date)) setDate(pickInitialDate(dates));
  }, [dates, date]);

  const couriers = useMemo(() => couriersOn(state, date), [state, date]);
  const dayDeliveries = useMemo(() => deliveryOrders(state, date), [state, date]);
  const courierOf = (o: Order) => effectiveCourier(o, state.meta[o.id]);
  const unassigned = dayDeliveries.filter((o) => !courierOf(o));
  // Specials: too big, too far or in the inner city. They stay out of the proposal and get a courier of their own.
  const specials = useMemo(() => specialsOf(dayDeliveries, state.business), [dayDeliveries, state.business]);
  const specialOrders = dayDeliveries.filter((o) => specials.has(o.id));
  const specialsOpen = specialOrders.filter((o) => !courierOf(o));
  const pickups = state.orders.filter((o) => o.deliveryDate === date && o.fulfilment === "afhalen").length;

  // Every trip of the day: one per courier and dagdeel.
  const trips = useMemo(
    () =>
      couriers.flatMap((courier) => {
        const runs = courierRuns(state, date, courier);
        return runs.map((r, i) => ({ courier, part: r.part, orders: r.orders, last: i === runs.length - 1, route: runRoute(state, date, courier, r, runs.length === 1) }));
      }),
    [couriers, state, date]
  );

  /** Saves rooster shifts; they show at once, like on the Rooster. */
  function saveShifts(shifts: RosterShiftInput[]) {
    for (const shift of shifts) {
      run(() => backend.saveShift(session, shift), patches.rosterSave(shift, session.name)).catch((err) => setError(err instanceof Error ? err.message : "Rooster bijwerken mislukt."));
    }
  }

  async function assign(order: Order, courier: string) {
    setBusy(`assign-${order.id}`);
    setError(null);
    try {
      await run(() => backend.assignCourier(session, order.id, courier));
      // Whoever delivers stands on the Rooster for bezorgen that dagdeel (Raquel, 7 december).
      const shift = missingShift(state, date, courier, orderPart(order));
      if (shift) {
        saveShifts([shift]);
        toast(`${courier.trim()} staat nu ook op het rooster: ${laneLabel(shift).toLowerCase()} ${timeRange(shift.start, shift.end)}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Indelen mislukt.");
    } finally {
      setBusy(null);
    }
  }

  /** The route went out to this courier (WhatsApp, or copied): their shift of that dagdeel is definitief, also on the Rooster. */
  function routeSent(courier: string, part: string, via: Via) {
    const shifts = routeSentShifts(state, date, courier, part, via, todayIso());
    if (shifts.length === 0) return;
    saveShifts(shifts);
    const fresh = shifts.some((s) => !state.roster.some((r) => r.id === s.id));
    toast(fresh ? `${courier} staat nu op het rooster, op definitief.` : `${courier} staat op definitief: route gestuurd.`);
  }

  /** The × on a stop: back to "Nog in te plannen". The route of that trip then shows as verouderd. */
  async function takeOut(order: Order) {
    await assign(order, "");
    toast(`${order.locationName || order.contactPerson} staat weer bij Nog in te plannen.`);
  }

  const dayRoutes = trips.map((t) => t.route).filter(Boolean);
  const totalKm = dayRoutes.reduce((sum, r) => sum + (r?.km ?? 0), 0);
  const staleTrips = trips.filter((t) => isRouteStale(t.orders, t.route, state.changes));
  // Calculated while the bike was still an option; the others are stale because something changed.
  const bikeTrips = staleTrips.filter((t) => isBikeRoute(t.route));
  const changedTrips = staleTrips.filter((t) => !isBikeRoute(t.route));
  const delivered = dayDeliveries.filter((o) => state.delivery[o.id]).length;

  const tripKey = (courier: string, part: string) => `${courier}|${part}`;
  const routeOf = (courier: string, part: string) => trips.find((t) => t.courier === courier && t.part === part)?.route;
  const startFor = (courier: string, part: string) => {
    if (startTimes[tripKey(courier, part)]) return startTimes[tripKey(courier, part)];
    const saved = routeOf(courier, part)?.startTime;
    if (saved) return saved;
    return defaultStart(state.volunteers, date, courier, part, state.roster);
  };
  /** The last trip of the day ends at the courier's home, when the address is known. */
  const endFor = (courier: string, last: boolean) => (last ? homeAddress(findVolunteer(state.volunteers, courier)) : "");

  async function computeTrip(trip: { courier: string; part: string; startTime: string; endAddress: string; orders: Order[] }) {
    const id = tripKey(trip.courier, trip.part);
    setBusy(id);
    setError(null);
    const request = (startTime: string) => ({
      date,
      courier: trip.courier,
      part: trip.part,
      // Car only; the script still knows "bicycling" for routes saved earlier.
      mode: "driving" as const,
      startTime,
      endAddress: trip.endAddress,
      minutesPerStop: PLANNING.minutesPerStop,
      // A fixed early delivery goes first; the other stops follow in the shortest order (needs the script of 3 december).
      stops: trip.orders.map((o) => ({ orderId: o.id, address: stopAddress(o), ...(isEarly(o) ? { first: true } : {}) }))
    });
    try {
      await run(async () => {
        const route = await backend.computeRoute(session, request(trip.startTime));
        setStartTimes((t) => ({ ...t, [id]: trip.startTime }));
        // A stop after the time the customer asked for: the trip leaves that much earlier, so it is there in time.
        const earlier = earlierStart(trip.orders, route);
        if (!earlier || toMinutes(earlier) < toMinutes(PLANNING.earliestStart)) return;
        await backend.computeRoute(session, request(earlier));
        setStartTimes((t) => ({ ...t, [id]: earlier }));
        const first = trip.orders.find((o) => lateBy(o, route.stopTimes[route.orderIds.indexOf(o.id)] ?? ""));
        toast(`${trip.courier} vertrekt om ${earlier.replace(/^0/, "")} in plaats van ${trip.startTime.replace(/^0/, "")}: zo is ${first ? first.locationName || first.contactPerson : "elke stop"} er vóór ${first ? deadline(first) : "de gevraagde tijd"}.`);
      });
    } catch (err) {
      setError(`${trip.courier}${trip.part ? ` (${trip.part})` : ""}: ${err instanceof Error ? err.message : "route berekenen mislukt"}`);
    } finally {
      setBusy(null);
    }
  }

  const tripRequest = (t: (typeof trips)[number]) => ({
    courier: t.courier,
    part: t.part,
    startTime: startFor(t.courier, t.part),
    endAddress: endFor(t.courier, t.last),
    orders: t.orders
  });

  async function computeMany(list: Array<Parameters<typeof computeTrip>[0]>) {
    setComputingAll(true);
    try {
      for (const t of list) await computeTrip(t);
    } finally {
      setComputingAll(false);
    }
    toast("Alle routes berekend. De bezorgers kunnen op pad.");
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <OrderFilters selectedDate={date} availableDates={dates} onDateChange={setDate} />

      <StatStrip
        items={[
          { label: "Bezorgers", value: couriers.length, hint: trips.length > couriers.length ? `${trips.length} ritten` : undefined },
          { label: "Bezorgingen", value: dayDeliveries.length, hint: `${unassigned.length} nog in te plannen${specialOrders.length ? ` · ${specialOrders.length} ${specialOrders.length === 1 ? "special" : "specials"}` : ""}${pickups ? ` · ${pickups} afhalen` : ""}` },
          { label: "Kilometers", value: `${formatNumber(Math.round(totalKm * 10) / 10)} km`, hint: `${dayRoutes.length} van ${trips.length} routes berekend` },
          { label: "Afgeleverd", value: `${delivered} / ${dayDeliveries.length}`, hint: "door de bezorgers afgevinkt" }
        ]}
      />

      {changedTrips.length > 0 ? (
        <Notice tone="warning">
          Na het berekenen zijn er bezorgingen bijgekomen, vervallen, verschoven of aangepast bij {Array.from(new Set(changedTrips.map((t) => t.courier))).join(", ")}. De volgorde en tijden kloppen daar niet meer.{" "}
          <button type="button" className="font-bold underline underline-offset-4" disabled={busy !== null} onClick={() => void computeMany(changedTrips.map(tripRequest))}>
            Deze routes opnieuw berekenen
          </button>
        </Notice>
      ) : null}
      {bikeTrips.length > 0 ? (
        <Notice tone="warning">
          De {bikeTrips.length === 1 ? "route" : "routes"} van {Array.from(new Set(bikeTrips.map((t) => t.courier))).join(", ")} {bikeTrips.length === 1 ? "is" : "zijn"} nog voor de fiets berekend. We bezorgen alleen met de auto.{" "}
          <button type="button" className="font-bold underline underline-offset-4" disabled={busy !== null} onClick={() => void computeMany(bikeTrips.map(tripRequest))}>
            Opnieuw berekenen voor de auto
          </button>
        </Notice>
      ) : null}

      <AutoPlanCard
        state={state}
        session={session}
        date={date}
        orders={dayDeliveries.filter((o) => !specials.has(o.id) || courierOf(o))}
        fixedIds={specialOrders.filter(courierOf).map((o) => o.id)}
        apart={specialsOpen.length}
        run={run}
        isDemo={isDemo}
        onApplied={(list) => computeMany(list)}
        onPlanned={(shifts) => {
          saveShifts(shifts);
          const names = Array.from(new Set(shifts.map((s) => s.name)));
          toast(`${names.join(", ")} ${names.length === 1 ? "staat" : "staan"} nu ook op het rooster.`);
        }}
      />

      <CourierAssignment
        title="Alle adressen"
        help="Een special (✦) krijgt een eigen bezorger en een eigen rit: een levering vóór 10:00, een grote bestelling, een adres ver weg of in de binnenstad van Amsterdam. Bij het kiezen staat bovenaan wie voor bezorgen op het rooster staat."
        state={state}
        date={date}
        orders={dayDeliveries}
        reasons={specials}
        grouped
        busy={busy}
        onAssign={assign}
      />

      <section>
        <SectionTitle
          title={`Stap 2 · Routes voor ${formatDayLabel(date)}`}
          help={`Rekent per bezorger de snelste volgorde vanaf de loods uit, met ${PLANNING.minutesPerStop} minuten per stop. Een levering vóór 10:00 is altijd de eerste stop. Zou een stop na de gevraagde tijd komen, dan schuift het vertrek vanzelf naar voren. De laatste rit eindigt bij huis. Met het kruisje haal je een stop uit een rit.`}
          action={
            <button type="button" className={primaryButton} disabled={busy !== null || trips.length === 0} onClick={() => void computeMany(trips.map(tripRequest))}>
              Bereken volgorde en tijden
            </button>
          }
        />
        {isDemo ? <p className="-mt-2 mb-3 text-xs text-gouwe-ink">Demo: kilometers zijn een schatting. Met de Sheet-koppeling rekent Google Maps de echte route.</p> : null}
        {trips.length > 0 ? (
          <div className="-mt-1 mb-3">
            <StatusLegend final="definitief: route gestuurd" />
          </div>
        ) : null}
        {/* Calculating routes calls Google Maps per trip: a real wait. Assigning a courier is quick and shows nothing. */}
        {computingAll || (busy && !busy.startsWith("assign-")) ? (
          <div className="mb-3">
            <OliebolLoader label="De routes worden berekend…" delay={600} />
          </div>
        ) : null}
        {error ? (
          <div className="mb-3">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : null}

        {[
          { title: "Aparte routes: specials", list: trips.filter((t) => t.orders.some((o) => specials.has(o.id))) },
          { title: "Gewone routes", list: trips.filter((t) => !t.orders.some((o) => specials.has(o.id))) }
        ].map((group, g, groups) =>
          group.list.length === 0 ? null : (
        <div key={group.title} className={g > 0 && groups[0].list.length > 0 ? "mt-5" : ""}>
        {groups.every((x) => x.list.length > 0) ? <h3 className={`mb-2 ${fieldLabel}`}>{group.title}</h3> : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {group.list.map((trip) => {
            const { courier, part, orders, route } = trip;
            const id = tripKey(courier, part);
            const stale = isRouteStale(orders, route, state.changes);
            const stops = orderedStops(orders, route);
            // A route once calculated for the bike has bike directions: then the plain car route past the stops.
            const mapsUrl = (!isBikeRoute(route) && route?.mapsUrl) || mapsRouteUrlForOrders(stops);
            const volunteer = findVolunteer(state.volunteers, courier);
            const link = appLink(`/bezorger?naam=${encodeURIComponent(courier)}&datum=${date}`);
            const pieces = orders.reduce((sum, o) => sum + o.withRaisins + o.withoutRaisins, 0);
            // The rooster is leading: once it has bezorgers for this day, a courier who is not on it stands out.
            const rosterLeads = rosterCouriers(state.roster, date).size > 0;
            const warnings = (
              rosterLeads
                ? [onRoster(state.roster, date, courier, part) ? "" : `${courier} staat ${part ? `in de ${part} ` : ""}niet op het rooster voor bezorgen.`]
                : [
                    volunteer && !volunteer.roles.autokoerier.wants ? `${courier} heeft zich niet als autokoerier aangemeld.` : "",
                    volunteer && volunteer.roles.autokoerier.wants && !signedUpOn(volunteer, date, part) ? `${courier} heeft zich niet voor ${part ? `de ${part} van ` : ""}deze dag aangemeld.` : ""
                  ]
            ).filter(Boolean);
            const done = orders.filter((o) => state.delivery[o.id]).length;
            // Does this courier know? The status of their bezorg-shift of this dagdeel, as on the Rooster.
            const shifts = courierShifts(state.roster, date, courier, part);
            const boxes = orders.reduce((sum, o) => sum + boxCount(o, state.printJobs?.find((j) => j.orderId === o.id)).total, 0);
            const message = [
              `Hoi ${courier}! Je bezorgroute voor ${formatDayLabel(date)}${part ? ` (${part})` : ""}:`,
              `${orders.length} ${orders.length === 1 ? "stop" : "stops"}, ${boxes} ${boxes === 1 ? "doos" : "dozen"}, ${pieces} oliebollen${route ? `, ${route.km.toLocaleString("nl-NL")} km (± ${formatTravelTime(route.minutes)})` : ""}.`,
              // The full address of the loods, so nobody has to ask for it (Raquel, 7 december).
              route?.startTime && !stale ? `Vertrek ${route.startTime} vanaf de loods, ${BUSINESS_ORIGIN.address}.` : `Je vertrekt vanaf de loods, ${BUSINESS_ORIGIN.address}.`,
              "",
              `Alle adressen, aantallen en opmerkingen: ${link}`,
              mapsUrl ? `Route in Google Maps: ${mapsUrl}` : "",
              "",
              // Link, name and bezorgerscode, so the courier can log in without asking (Mark, 7 december).
              ...loginLines(["bezorger"], state.loginCodes),
              "",
              "Succes en bedankt!"
            ]
              .filter((line, i, all) => line !== "" || all[i - 1] !== "")
              .join("\n");
            const waUrl = `https://wa.me/${volunteer?.phone ? whatsappNumber(volunteer.phone) : ""}?text=${encodeURIComponent(message)}`;
            const ends = route ? route.endAddress : endFor(courier, trip.last);
            const etaOf = (o: Order) => (route && !stale ? route.stopTimes[route.orderIds.indexOf(o.id)] ?? "" : "");
            // A stop after the time the customer asked for. Calculating moves the departure by itself; this shows
            // for a route from before that, a departure set by hand, or a stop that cannot make it at all.
            const late = stops.map((o) => ({ order: o, eta: etaOf(o), until: lateBy(o, etaOf(o)) })).filter((x) => x.until);
            const earlier = route && late.length > 0 ? earlierStart(orders, route) : "";
            const fix = earlier && toMinutes(earlier) >= toMinutes(PLANNING.earliestStart) ? earlier : "";

            return (
              <Card key={id} className="grid content-start gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={courier} size={36} />
                    <div>
                      <p className="font-serif text-lg font-bold text-krent">
                        {courier}
                        {part ? <span className="font-sans text-sm font-normal text-oliebol"> · {part}</span> : null}
                      </p>
                      <p className="text-xs text-muted">
                        {orders.length} {orders.length === 1 ? "stop" : "stops"} · {pieces} oliebollen · {done} van {orders.length} afgeleverd
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {shifts.length > 0 ? <StatusMark status={leastStatus(shifts)} words /> : null}
                    {route ? (
                      <Badge tone={stale ? "aandacht" : "klaar"}>
                        {route.km.toLocaleString("nl-NL")} km · ± {formatTravelTime(route.minutes)}{stale ? " · verouderd" : ""}
                      </Badge>
                    ) : (
                      <Badge>Nog niet berekend</Badge>
                    )}
                    <label className="flex items-center gap-1 text-xs text-muted">
                      Vertrek
                      <input
                        type="time"
                        className={`${inputClass} !w-28 py-1 text-xs`}
                        value={startFor(courier, part)}
                        onChange={(e) => setStartTimes((t) => ({ ...t, [id]: e.target.value }))}
                        aria-label={`Vertrektijd ${courier}${part ? ` ${part}` : ""}`}
                      />
                    </label>
                  </div>
                </div>
                {warnings.length > 0 ? (
                  <Notice tone="warning">
                    <ul className="grid gap-0.5 text-xs">
                      {warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </Notice>
                ) : null}

                {late.length > 0 ? (
                  <Notice tone="warning">
                    <ul className="grid gap-1 text-xs">
                      {late.map((x) => (
                        <li key={x.order.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="inline-flex items-center gap-1.5">
                            <Icon name="clock" className="h-3.5 w-3.5" />
                            <span>
                              <span className="font-bold">{x.order.locationName || x.order.contactPerson}</span>{" "}
                              {fix ? `komt om ${x.eta} aan, gevraagd is vóór ${x.until}.` : `past niet in deze rit: ${x.eta} in plaats van vóór ${x.until}, ook als ${courier} om ${PLANNING.earliestStart.replace(/^0/, "")} vertrekt.`}
                            </span>
                          </span>
                          {!fix && !x.order.supplierName.trim() && !state.delivery[x.order.id] ? (
                            <button type="button" className="font-bold underline underline-offset-4" disabled={busy !== null} onClick={() => void takeOut(x.order)}>
                              Haal uit deze rit
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                    {fix ? (
                      <p className="mt-1 text-xs">
                        <button type="button" className="font-bold underline underline-offset-4" disabled={busy !== null} onClick={() => void computeTrip({ ...tripRequest(trip), startTime: fix })}>
                          Vertrek om {fix.replace(/^0/, "")}
                        </button>
                        : dan is elke stop van deze rit op tijd.
                      </p>
                    ) : (
                      <p className="mt-1 text-xs">Daarna staat hij bij Nog in te plannen en geef je hem een eigen bezorger.</p>
                    )}
                  </Notice>
                ) : null}

                <ol className="grid gap-1 text-sm text-krent">
                  {stops.map((o, i) => {
                    const eta = etaOf(o);
                    const name = o.locationName || o.contactPerson;
                    // The courier column of the Sheet wins from an empty choice here: such a stop can only be moved there.
                    const removable = !o.supplierName.trim() && !state.delivery[o.id];
                    return (
                      <li key={o.id} className="flex items-start gap-2">
                        <span className="w-5 shrink-0 text-right font-bold tabular-nums text-feest-ink">{i + 1}.</span>
                        <span className={`w-11 shrink-0 tabular-nums ${lateBy(o, eta) ? "font-bold text-gouwe-ink" : "text-muted"}`}>{eta || o.plannedTime || ""}</span>
                        <span className={`min-w-0 flex-1 ${state.delivery[o.id] ? "text-muted line-through" : ""}`}>
                          {name} · {stopAddress(o)}
                          {o.deliveryMoment ? <span className="text-muted"> · {o.deliveryMoment}</span> : null}
                          <DeliveryContactLine className="text-xs" contact={deliveryContact(o, state.meta[o.id])} />
                        </span>
                        {specials.get(o.id)?.some((r) => r.kind === "vroeg") ? (
                          <Badge tone={!eta ? "aandacht" : lateBy(o, eta) ? "aandacht" : "klaar"}>
                            <span className="inline-flex items-center gap-1">
                              <Icon name="clock" className="h-3 w-3" />
                              {eta && !lateBy(o, eta) ? "✓ " : ""}vóór {deadline(o)}
                            </span>
                          </Badge>
                        ) : specials.has(o.id) ? (
                          <Tag>✦ Special</Tag>
                        ) : lateBy(o, eta) ? (
                          <Badge tone="aandacht">
                            <span className="inline-flex items-center gap-1">
                              <Icon name="clock" className="h-3 w-3" />
                              vóór {lateBy(o, eta)}
                            </span>
                          </Badge>
                        ) : null}
                        {state.delivery[o.id] ? <Badge tone="klaar">✓ {state.delivery[o.id].deliveredAt.slice(11, 16)}</Badge> : null}
                        {removable ? (
                          <button
                            type="button"
                            className="-my-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-base leading-none text-muted transition hover:bg-vul hover:text-krent disabled:opacity-40"
                            disabled={busy !== null}
                            onClick={() => void takeOut(o)}
                            aria-label={`Haal ${name} uit de rit van ${courier}`}
                            title="Uit deze rit halen"
                          >
                            ×
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
                <p className="-mt-1 text-xs text-muted">{ends ? `Eindigt bij huis (${ends}).` : "Eindigt weer bij de loods."}</p>

                <div className="flex flex-wrap items-center gap-1">
                  <a className={`${primaryButton} mr-1`} href={waUrl} target="_blank" rel="noreferrer" onClick={() => routeSent(courier, part, "whatsapp")}>
                    <Icon name="whatsapp" />
                    Stuur via WhatsApp
                  </a>
                  <button type="button" className={ghostButton} disabled={busy !== null} onClick={() => void computeTrip(tripRequest(trip))}>
                    {busy === id ? "Berekenen…" : route ? "Opnieuw berekenen" : "Route berekenen"}
                  </button>
                  {mapsUrl ? (
                    <a className={ghostButton} href={mapsUrl} target="_blank" rel="noreferrer">
                      Google Maps
                    </a>
                  ) : null}
                  <CopyButton text={message} label="Kopieer bericht" done="Bericht gekopieerd" className={ghostButton} onCopied={() => routeSent(courier, part, "")} />
                </div>
                {!volunteer?.phone ? (
                  <p className="text-xs text-muted">Geen telefoonnummer van deze bezorger bij de aanmeldingen: WhatsApp vraagt zelf aan wie je het stuurt.</p>
                ) : null}
              </Card>
            );
          })}
        </div>
        </div>
          )
        )}
        {couriers.length === 0 ? <EmptyState title="Nog geen bezorgers ingedeeld." text="Maak hierboven een voorstel of deel de bezorgingen zelf in; daarna verschijnen hier de routes." /> : null}
      </section>
    </div>
  );
}

interface CourierAssignmentProps {
  title: string;
  help: string;
  /** Why each order is a special; adds a column. */
  reasons?: Map<string, SpecialReason[]>;
  /** Orders without a courier first, under their own heading. */
  grouped?: boolean;
  state: DashboardState;
  date: string;
  orders: Order[];
  busy: string | null;
  onAssign: (order: Order, courier: string) => Promise<void>;
}

/** Table to divide the day's deliveries over couriers; volunteers available that day come first. */
function CourierAssignment({ title, help, reasons, grouped = false, state, date, orders, busy, onAssign }: CourierAssignmentProps) {
  const assignedNames = Array.from(new Set(orders.map((o) => effectiveCourier(o, state.meta[o.id])).filter(Boolean)));
  const known = new Set(state.volunteers.map((v) => v.name));
  const extra = assignedNames.filter((n) => !known.has(n));
  const byPlace = (a: Order, b: Order) => (a.city + a.address).localeCompare(b.city + b.address);
  const has = (o: Order) => Boolean(effectiveCourier(o, state.meta[o.id]));
  const open = orders.filter((o) => !has(o)).sort(byPlace);
  const sorted = grouped ? [...open, ...orders.filter(has).sort(byPlace)] : [...orders].sort(byPlace);
  const columns = 4;
  const [filter, setFilter] = useState<"alle" | "specials" | "open">("alle");
  const shownIds = new Set((filter === "specials" ? orders.filter((o) => reasons?.has(o.id)) : filter === "open" ? open : orders).map((o) => o.id));
  // "Andere naam…" opens a small field in the row instead of a browser prompt.
  const [otherFor, setOtherFor] = useState<string | null>(null);
  const [otherName, setOtherName] = useState("");

  return (
    <Card>
      <SectionTitle
        title={title}
        help={help}
        action={
          reasons ? (
            <Segmented
              label="Toon"
              value={filter}
              onChange={setFilter}
              options={[
                ["alle", `Alle · ${orders.length}`],
                ["specials", `✦ Specials · ${orders.filter((o) => reasons.has(o.id)).length}`],
                ["open", `Nog in te plannen · ${open.length}`]
              ]}
            />
          ) : null
        }
      />
      {orders.length === 0 ? <p className="text-sm text-muted">Geen bezorgingen op deze dag.</p> : null}
      {grouped && orders.length > 0 && open.length === 0 ? <p className="mb-2 text-sm text-kerst-ink">✓ Alles heeft een bezorger.</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className={`border-b border-lijn-2 text-left ${fieldLabel}`}>
              <th className="py-2 pr-3 font-bold">Bezorging</th>
              <th className="py-2 pr-3 font-bold">Adres</th>
              <th className="py-2 pr-3 text-right font-bold">Bollen</th>
              <th className="py-2 font-bold">Bezorger</th>
            </tr>
          </thead>
          <tbody>
            {sorted.filter((o) => shownIds.has(o.id)).map((order, index, list) => {
              const current = effectiveCourier(order, state.meta[order.id]);
              const part = orderPart(order);
              const currentShifts = current ? courierShifts(state.roster, date, current, part) : [];
              const candidates = courierCandidates(state.volunteers, date, part);
              // Who is on the rooster for bezorgen comes first; the others stay available below.
              const planned = [...rosterCouriers(state.roster, date).values()].filter((c) => onRoster(state.roster, date, c.name, part)).map((c) => c.name);
              const isPlanned = (name: string) => planned.some((n) => n.toLowerCase() === name.trim().toLowerCase());
              const fits = candidates.available.filter((v) => !isPlanned(v.name));
              const others = candidates.others.filter((v) => !isPlanned(v.name));
              // One heading above the orders without a courier and one above the rest.
              const isOpen = (o: Order) => !has(o);
              const firstDone = list.findIndex((o) => !isOpen(o));
              const heading = !grouped || filter === "open" || !list.some(isOpen) ? "" : index === 0 ? `Nog in te plannen · ${list.filter(isOpen).length}` : index === firstDone ? `Ingedeeld · ${list.length - firstDone}` : "";
              return (
                <Fragment key={order.id}>
                {heading ? (
                  <tr>
                    <td colSpan={columns} className={`pb-1 ${index === 0 ? "pt-3" : "pt-5"} ${fieldLabel} ${index === 0 ? "!text-gouwe-ink" : ""}`}>
                      {index === 0 ? "~ " : ""}
                      {heading}
                    </td>
                  </tr>
                ) : null}
                <tr className="border-b border-lijn align-top last:border-0">
                  <td className="py-2.5 pr-3">
                    <p className="font-bold text-krent">{order.locationName || order.contactPerson}</p>
                    {order.deliveryMoment || part ? <p className="text-xs text-muted">{order.deliveryMoment || part}</p> : null}
                    {reasons?.has(order.id) ? (
                      <p className="mt-1 flex flex-wrap gap-1">
                        {(reasons.get(order.id) ?? []).map((r) => (
                          <Tag key={r.kind}>
                            {r.kind === "vroeg" ? <Icon name="clock" className="h-3 w-3" /> : "✦"} {r.label} · {r.detail}
                          </Tag>
                        ))}
                      </p>
                    ) : null}
                    <DeliveryContactLine className="text-xs" contact={deliveryContact(order, state.meta[order.id])} />
                  </td>
                  <td className="py-2.5 pr-3 text-oliebol">{stopAddress(order)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{order.withRaisins + order.withoutRaisins}</td>
                  <td className="py-2">
                    {otherFor === order.id ? (
                      <form
                        className="flex gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!otherName.trim()) return;
                          void onAssign(order, otherName.trim());
                          setOtherFor(null);
                          setOtherName("");
                        }}
                      >
                        <input className={`${inputClass} py-1`} autoFocus placeholder="Naam van de bezorger" value={otherName} onChange={(e) => setOtherName(e.target.value)} aria-label="Naam van de bezorger" />
                        <button type="submit" className={`${primaryButton} min-h-[34px] px-3 py-1`}>
                          Indelen
                        </button>
                        <button type="button" className={`${secondaryButton} min-h-[34px] px-3 py-1`} onClick={() => setOtherFor(null)}>
                          ×
                        </button>
                      </form>
                    ) : (
                    <select
                      className={`${inputClass} py-1 ${current ? "" : "border-gouwe bg-gouwe-50"}`}
                      value={current}
                      disabled={busy === `assign-${order.id}`}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === "__other") {
                          setOtherFor(order.id);
                          return;
                        }
                        void onAssign(order, value);
                      }}
                      aria-label={`Bezorger voor ${order.locationName}`}
                    >
                      <option value="">Nog niet ingedeeld</option>
                      {planned.length > 0 ? (
                        <optgroup label="Op het rooster">
                          {planned.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {fits.length > 0 ? (
                        <optgroup label={planned.length > 0 ? "Aangemeld, niet op het rooster" : part ? `Beschikbaar in de ${part}` : "Beschikbaar deze dag"}>
                          {fits.map((v) => (
                            <option key={v.id} value={v.name}>
                              {v.name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {others.length > 0 ? (
                        <optgroup label="Niet aangemeld voor dit moment">
                          {others.map((v) => (
                            <option key={v.id} value={v.name}>
                              {v.name}
                              {v.roles.autokoerier.wants ? "" : " (alleen als fietskoerier aangemeld)"}
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {extra.filter((name) => !isPlanned(name)).map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                      <option value="__other">Andere naam…</option>
                    </select>
                    )}
                    {currentShifts.length > 0 && otherFor !== order.id ? (
                      <span className="mt-1 flex">
                        <StatusMark status={leastStatus(currentShifts)} words />
                      </span>
                    ) : null}
                  </td>
                </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

