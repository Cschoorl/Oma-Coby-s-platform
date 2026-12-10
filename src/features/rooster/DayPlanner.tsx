import { useState, type FormEvent } from "react";
import type { RosterShift, Volunteer } from "../../types/dashboard";
import { Avatar } from "../../components/Avatar";
import { Badge, Help, Tag, chipButton, tagClass, taskTag, ConfirmPanel, CopyButton, EmptyState, Icon, Segmented, fieldLabel, formatNumber, ghostButton, inputClass, primaryButton, secondaryButton, textAction, toast } from "../../components/ui";
import type { Planner } from "./planner";
import { barEventOn } from "../../config";
import type { DayDemand } from "./demand";
import { canDo, hintsFor, laneKey, laneLabel, minutes, nameKey, parseTime, plannedDays, timeRange, type Lane, type RosterDay } from "./roster";
import { leastStatus, plainNote } from "./status";
import { StatusMark } from "./StatusMark";

/*
 * One day of the rooster: on the left the shifts with how many people each needs and who is planned,
 * on the right who signed up for that day. Drag a name onto a shift, or use the + buttons.
 */

const stepButton = "grid h-8 w-8 place-items-center rounded-md bg-vul text-base font-bold text-krent hover:bg-vul-2 disabled:cursor-not-allowed disabled:opacity-40";
const dropClass = "bg-gouwe-50 ring-2 ring-gouwe";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function DayPlanner({ day, lanes, allLanes, p }: { day: RosterDay; lanes: Lane[]; allLanes: Lane[]; p: Planner }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // Which message the buttons below open: from two days before the shift it is the final briefing.
  const soon = Math.round((new Date(`${day.iso}T12:00:00`).getTime() - new Date(`${p.today}T12:00:00`).getTime()) / 86400000) <= 1;
  const [kind, setKind] = useState<"notice" | "briefing">(soon ? "briefing" : "notice");

  const onDay = p.roster.filter((s) => s.date === day.iso);
  const available = p.persons.filter((v) => lanes.some((l) => canDo(v, l)));
  // Who has nothing yet today comes first: they are the ones to plan.
  const busy = (v: Volunteer) => Number(onDay.some((s) => nameKey(s.name) === nameKey(v.name)));
  const pool = [...available].sort((a, b) => busy(a) - busy(b) || a.name.localeCompare(b.name, "nl"));

  const q = nameKey(query);
  const others = q ? p.persons.filter((v) => !available.includes(v) && nameKey(v.name).includes(q)).slice(0, 6) : [];
  const unknown = q && !p.persons.some((v) => nameKey(v.name) === q) ? query.trim() : "";

  const demand = p.dayDemand(day.iso);
  // One briefing per person, also when they have two shifts that day.
  const briefed = Array.from(new Map(onDay.map((s) => [nameKey(s.name), s.name])).values()).sort((a, b) => a.localeCompare(b, "nl"));

  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid content-start">
        <DaySummary date={day.iso} demand={demand} lanes={lanes} p={p} />
        <p className={fieldLabel}>Diensten</p>
        {lanes.length === 0 ? <p className="py-3 text-sm text-muted">Op deze dag zijn er geen diensten.</p> : null}
        {lanes.map((lane, i) => (
          <LaneSection key={lane.key} lane={lane} first={i === 0} allLanes={allLanes} editing={editing} setEditing={setEditing} p={p} />
        ))}
      </div>

      <aside
        {...p.target("pool", (drag) => {
          if (drag.kind === "shift") p.remove(drag.id);
        })}
        className={`grid content-start gap-2 rounded-md ${p.over === "pool" && p.drag?.kind === "shift" ? dropClass : ""}`}
        aria-label="Beschikbaar op deze dag"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <p className={fieldLabel}>
            Beschikbaar <span className="tabular-nums">· {pool.length}</span>
          </p>
          <Help label="Wat betekenen de knoppen">
            <span className="grid gap-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded-full bg-krent px-1.5 font-bold text-meel">✓</span> staat op die dienst
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className={`rounded-full px-1.5 font-bold ${tagClass.mist}`}>+</span> heeft zich ervoor aangemeld: klik om in te plannen
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded-full border border-dashed border-lijn-2 px-1.5 font-bold">+</span> niet voor opgegeven, wel inzetbaar waar nodig
              </span>
              <span>Slepen naar een dienst kan ook.</span>
            </span>
          </Help>
        </div>
        {p.drag?.kind === "shift" ? <p className="rounded-md border border-dashed border-lijn-2 px-3 py-2 text-xs text-muted">Laat hier los om iemand van de dienst te halen.</p> : null}
        {pool.length === 0 ? (
          <EmptyState title="Nog niemand voor deze dag." text="Zodra iemand zich voor deze dag aanmeldt, staat die hier. Iemand anders inplannen kan hieronder." />
        ) : (
          <ul className="grid">
            {pool.map((v) => (
              <PoolRow key={v.id} name={v.name} person={v} lanes={lanes} p={p} />
            ))}
          </ul>
        )}

        <label className="relative mt-2 block">
          <span className="sr-only">Zoek iemand anders om in te plannen</span>
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className={`${inputClass} pl-9`} type="search" placeholder="Iemand anders inplannen" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {q ? (
          <ul className="grid">
            {others.map((v) => (
              <PoolRow key={v.id} name={v.name} person={v} lanes={lanes} p={p} />
            ))}
            {unknown ? <PoolRow name={unknown} lanes={lanes} p={p} /> : null}
          </ul>
        ) : null}
      </aside>

      {briefed.length > 0 ? (
        <section className="grid gap-2 border-t border-lijn pt-4 lg:col-span-2" aria-label="Inlichten en briefing">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
              <p className={fieldLabel}>Inlichten en briefing</p>
              <Help>
                Twee berichten per persoon. <b>Je staat ingepland</b>: zodra iemand op het rooster staat, zonder route. <b>Definitieve briefing</b>: de avond ervoor, met de tijden en voor bezorgers de route. Het bericht staat klaar in WhatsApp of je mail; versturen doe je zelf. Zodra je het opent, springt de status mee: megafoon is ingelicht, vlaggetje is definitief.
              </Help>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented label="Bericht" value={kind} onChange={setKind} options={[["notice", "Je staat ingepland"], ["briefing", "Definitieve briefing"]]} />
              {onDay.some((s) => p.status(s).step < 2) ? (
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => {
                    p.mark(onDay, { final: true });
                    toast(`${day.label} staat op definitief.`);
                  }}
                >
                  Zet de hele dag op definitief
                </button>
              ) : (
                <span className="text-xs font-bold text-kerst-ink">✓ Deze dag is definitief</span>
              )}
            </div>
          </div>
          <ul className="grid">
            {briefed.map((name) => {
              const shifts = onDay.filter((s) => nameKey(s.name) === nameKey(name)).sort((x, y) => minutes(x.start) - minutes(y.start));
              const m = kind === "briefing" ? p.briefing(name, day.iso) : p.notice(name, shifts);
              const status = leastStatus(shifts);
              const sent = (via: "whatsapp" | "mail") => p.mark(shifts, kind === "briefing" ? { informed: via, final: true } : { informed: via });
              return (
                <li key={name} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-lijn py-2 last:border-0">
                  <Avatar name={name} size={30} />
                  <span className="min-w-[160px] flex-1">
                    <span className="block text-sm font-bold text-krent">{name}</span>
                    <span className="block text-xs tabular-nums text-muted">
                      {shifts.map((s) => `${laneLabel(s)} ${timeRange(s.start, s.end)}`).join(" · ")}
                      {m.hasPhone ? "" : " · geen telefoonnummer bekend: WhatsApp vraagt zelf aan wie"}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <StatusMark status={status} words />
                      {status.step === 0 ? (
                        <button type="button" className={chipButton} onClick={() => p.mark(shifts, { informed: "" })}>
                          Weet het al
                        </button>
                      ) : null}
                      {status.step === 1 ? (
                        <button type="button" className={chipButton} onClick={() => p.mark(shifts, { final: true })}>
                          Zet op definitief
                        </button>
                      ) : null}
                      {status.step > 0 ? (
                        <button type="button" className={chipButton} onClick={() => p.mark(shifts, status.step === 2 ? { final: false } : { informed: false })}>
                          Zet terug
                        </button>
                      ) : null}
                    </span>
                  </span>
                  <a className={`${secondaryButton} min-h-[36px] px-3 py-1`} href={m.whatsapp} target="_blank" rel="noreferrer" onClick={() => sent("whatsapp")} aria-label={`Open WhatsApp met het bericht voor ${name}`}>
                    <Icon name="whatsapp" />
                    Stuur via WhatsApp
                  </a>
                  {m.mail ? (
                    <a className={`${secondaryButton} min-h-[36px] px-3 py-1`} href={m.mail} onClick={() => sent("mail")} aria-label={`Open een mail met het bericht voor ${name}`}>
                      <Icon name="mail" />
                      Stuur via mail
                    </a>
                  ) : null}
                  <CopyButton text={m.message} label="Kopieer bericht" done="Bericht gekopieerd" className={ghostButton} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** One shift of the day: the task and its time, how many people it needs and who is planned. */
function LaneSection({ lane, first, allLanes, editing, setEditing, p }: { lane: Lane; first: boolean; allLanes: Lane[]; editing: string | null; setEditing: (id: string | null) => void; p: Planner }) {
  const [confirmAll, setConfirmAll] = useState(false);
  const [editingTimes, setEditingTimes] = useState(false);
  const shifts = p.roster.filter((s) => laneKey(s) === lane.key);
  // A bar event: its times can be changed here (Raquel, 8 December: the Olieborrel starts at 14:30, not 13:00).
  const barEvent = lane.role === "oliebollenbar" && lane.option ? barEventOn(lane.date) : null;
  const open = Math.max(0, lane.needed - shifts.length);
  const label = laneLabel(lane);
  // The same shift on the other days; every event of the bar is its own shift, so not for the bar.
  // Days whose number follows the orders are left alone: there "nodig" is not the planner's to copy.
  const sameShift = lane.option && lane.role !== "oliebollenbar" ? allLanes.filter((l) => l.option && l.role === lane.role && l.part === lane.part && !p.demand(l)) : [];
  const differs = sameShift.some((l) => l.needed !== lane.needed);
  // What the orders of now ask for (bezorgen and inpakken), against who signed up.
  const asked = p.demand(lane);
  const signedUp = p.signedUp(lane);

  return (
    <section
      {...p.target(lane.key, (drag) => p.dropOn(lane, drag))}
      aria-label={label}
      className={`grid gap-2 rounded-md py-3 ${first ? "" : "border-t border-lijn"} ${p.over === lane.key ? dropClass : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="flex flex-wrap items-center gap-2">
          <Tag tone={taskTag[lane.role]}>{label}</Tag>
          {barEvent ? (
            <button
              type="button"
              className={`${textAction} tabular-nums`}
              aria-expanded={editingTimes}
              aria-label={`Tijden van ${barEvent.name} wijzigen: aanwezig ${lane.start} tot ${lane.end}, evenement ${barEvent.event}`}
              onClick={() => setEditingTimes(!editingTimes)}
            >
              Aanwezig {lane.start}–{lane.end}
            </button>
          ) : (
            <span className="text-sm tabular-nums text-krent">
              {lane.start}–{lane.end}
            </span>
          )}
          {barEvent ? <span className="text-xs tabular-nums text-muted">Evenement {barEvent.event}</span> : null}
          {lane.location ? <span className="text-xs text-muted">{lane.location}</span> : null}
        </p>
        {lane.option ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="text-xs text-muted">
              <b className="tabular-nums text-krent">{shifts.length}</b> van
            </span>
            <button type="button" className={stepButton} disabled={lane.needed <= 0} aria-label={`${label}: één minder nodig`} onClick={() => p.setNeeded([{ date: lane.date, role: lane.role, part: lane.part, needed: lane.needed - 1 }])}>
              −
            </button>
            <span className="min-w-[2ch] text-center font-serif text-lg font-bold tabular-nums text-krent" aria-label={`${lane.needed} nodig`}>
              {lane.needed}
            </span>
            <button type="button" className={stepButton} disabled={lane.needed >= 99} aria-label={`${label}: één meer nodig`} onClick={() => p.setNeeded([{ date: lane.date, role: lane.role, part: lane.part, needed: lane.needed + 1 }])}>
              +
            </button>
            <span className="text-xs text-muted">nodig</span>
          </span>
        ) : null}
      </div>

      {barEvent && editingTimes ? <BarTimesForm lane={lane} shifts={shifts} onClose={() => setEditingTimes(false)} p={p} /> : null}

      {/* Where the number "nodig" comes from. It follows the orders by itself; only a number the planner chose differs. */}
      {asked ? (
        <p className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-oliebol">
          {lane.needed === asked.needed ? (
            <span title={`${asked.needed} nodig: ${asked.why}`}>
              Bestellingen vragen {asked.needed} · {signedUp} aangemeld
            </span>
          ) : (
            <>
              <span title={asked.why}>
                Zelf ingesteld op {lane.needed} · bestellingen vragen <b className="tabular-nums text-krent">{asked.needed}</b> · {signedUp} aangemeld
              </span>
              <button type="button" className={chipButton} onClick={() => p.setNeeded([{ date: lane.date, role: lane.role, part: lane.part, needed: asked.needed }])}>
                Zet terug op {asked.needed}
              </button>
            </>
          )}
        </p>
      ) : null}

      {/* A number taken from this day's orders is not one to copy to every day. */}
      {differs && !confirmAll && asked?.needed !== lane.needed ? (
        <p className="-mt-1 text-right">
          <button type="button" className={textAction} onClick={() => setConfirmAll(true)}>
            Zet {lane.needed} op alle dagen
          </button>
        </p>
      ) : null}
      {confirmAll ? (
        <ConfirmPanel
          confirmLabel="Ja, op alle dagen"
          onCancel={() => setConfirmAll(false)}
          onConfirm={() => {
            p.setNeeded(sameShift.map((l) => ({ date: l.date, role: l.role, part: l.part, needed: lane.needed })));
            setConfirmAll(false);
            toast(`${label}: ${lane.needed} nodig op alle ${sameShift.length} dagen.`);
          }}
        >
          <p>
            Bij <b>{label.toLowerCase()}</b> komt op alle {sameShift.length} dagen <b>{lane.needed} nodig</b> te staan. Wat je per dag had ingesteld, vervalt.
          </p>
        </ConfirmPanel>
      ) : null}

      {shifts.length > 0 ? (
        <ul className="grid">
          {shifts.map((s) => (
            <PlannedRow key={s.id} shift={s} lane={lane} editing={editing === s.id} setEditing={setEditing} p={p} />
          ))}
        </ul>
      ) : null}
      {open > 0 ? (
        <p className="rounded-md border border-dashed border-lijn-2 px-3 py-2 text-xs text-muted">
          Nog {open} nodig: sleep een naam hierheen.
        </p>
      ) : null}
      {/* Whoever has deliveries on Routes but no shift here: one click puts them on it (Raquel, 7 december). */}
      {p.couriersFromRoutes(lane).map((name) => (
        <p key={name} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-dashed border-lijn-2 px-3 py-2 text-xs text-krent">
          <span>
            <b>{name}</b> rijdt volgens Routes{lane.part ? ` in de ${lane.part}` : ""}, maar staat hier nog niet.
          </span>
          <button type="button" className={textAction} onClick={() => p.assign(name, lane)}>
            Zet op het rooster
          </button>
        </p>
      ))}
    </section>
  );
}

/** Someone on a shift: drag to another shift or day, click the time to change it, × to take them off. */
function PlannedRow({ shift, lane, editing, setEditing, p }: { shift: RosterShift; lane: Lane; editing: boolean; setEditing: (id: string | null) => void; p: Planner }) {
  const hints = hintsFor(shift, p.person(shift.name), lane, p.roster, p.lanesOn(shift.date));
  return (
    <li className={`grid gap-2 py-1.5 ${p.drag?.kind === "shift" && p.drag.id === shift.id ? "opacity-50" : ""}`}>
      <div className="flex cursor-grab items-center gap-2 active:cursor-grabbing" draggable onDragStart={(e) => p.startDrag(e, { kind: "shift", id: shift.id })} onDragEnd={p.endDrag}>
        <Avatar name={shift.name} size={30} />
        <span className="min-w-0 flex-1">
          <button type="button" className="block max-w-full truncate text-left text-sm font-bold text-krent underline-offset-4 hover:underline" onClick={() => p.openPerson(shift.name)}>
            {shift.name}
          </button>
          {plainNote(shift.note) ? <span className="block text-xs text-oliebol">{plainNote(shift.note)}</span> : null}
          {hints.length ? <span className="block text-xs text-muted">{capital(hints.join(" · "))}</span> : null}
        </span>
        <StatusMark status={p.status(shift)} quiet />
        <button type="button" className={`${textAction} tabular-nums`} aria-expanded={editing} aria-label={`Tijden van ${shift.name} wijzigen, nu ${shift.start} tot ${shift.end}`} onClick={() => setEditing(editing ? null : shift.id)}>
          {shift.start}–{shift.end}
        </button>
        <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-lg font-bold text-oliebol hover:bg-vul hover:text-krent" aria-label={`Haal ${shift.name} van deze dienst`} onClick={() => p.remove(shift.id)}>
          ×
        </button>
      </div>
      {editing ? <ShiftForm shift={shift} onClose={() => setEditing(null)} p={p} /> : null}
    </li>
  );
}

/**
 * The times of one bar event: when the event itself runs (shown on the signup next to the helpers' time) and when
 * the helpers are there. Saved in the Agenda tab, so the signup and the Rooster follow at once; whoever is already
 * planned with the old time moves along, unless the planner unticks that.
 */
function BarTimesForm({ lane, shifts, onClose, p }: { lane: Lane; shifts: RosterShift[]; onClose: () => void; p: Planner }) {
  const bar = barEventOn(lane.date);
  const [eventFrom = "", eventTo = ""] = (bar?.event ?? "").split(/\s*[–-]\s*/);
  const [form, setForm] = useState({ eventFrom, eventTo, from: lane.start, to: lane.end });
  // Only who still has the old time of the shift; a time set per person stays theirs.
  const following = shifts.filter((s) => s.start === lane.start && s.end === lane.end);
  const [moveAlong, setMoveAlong] = useState(true);
  const [error, setError] = useState("");
  if (!bar) return null;
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!bar) return;
    const [ef, et, af, at] = [form.eventFrom, form.eventTo, form.from, form.to].map(parseTime);
    if (!ef || !et || !af || !at) return setError("Vul de tijden in als 14:30 en 17:00.");
    if (minutes(et) <= minutes(ef)) return setError("Bij het evenement ligt de eindtijd vóór de begintijd.");
    if (minutes(at) <= minutes(af)) return setError("Bij aanwezig ligt de eindtijd vóór de begintijd.");
    const event = `${ef}–${et}`;
    const time = `${af}–${at}`;
    // The standard time is stored as empty, so a later change in config.ts still comes through.
    p.setBarTimes({ date: lane.date, time: time === bar.standard.time ? "" : time, event: event === bar.standard.event ? "" : event });
    const moved = moveAlong && (af !== lane.start || at !== lane.end) ? following : [];
    for (const s of moved) p.save({ id: s.id, date: s.date, role: s.role, part: s.part, start: af, end: at, name: s.name, location: s.location, note: s.note });
    toast(`${bar.name}: evenement ${event}, aanwezig ${time}.${moved.length ? ` ${moved.length} ${moved.length === 1 ? "dienst schoof" : "diensten schoven"} mee.` : ""}`);
    onClose();
  }

  const field = (key: keyof typeof form, label: string, autoFocus = false) => (
    <label className="grid w-[76px] gap-1">
      <span className={fieldLabel}>{label}</span>
      <input className={`${inputClass} tabular-nums`} value={form[key]} onChange={set(key)} inputMode="numeric" autoFocus={autoFocus} />
    </label>
  );

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-md bg-vul px-3 py-3">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-xs font-bold text-krent">Evenement</legend>
          <div className="flex gap-2">
            {field("eventFrom", "Van", true)}
            {field("eventTo", "Tot")}
          </div>
        </fieldset>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-xs font-bold text-krent">Aanwezig</legend>
          <div className="flex gap-2">
            {field("from", "Van")}
            {field("to", "Tot")}
          </div>
        </fieldset>
      </div>
      <p className="text-xs text-muted">Allebei staan op het aanmeldformulier. Aanwezig is inclusief opbouwen en opruimen, en komt in de berichten aan wie ingepland staat.</p>
      {following.length > 0 ? (
        <label className="flex items-center gap-2 text-sm text-krent">
          <input type="checkbox" className="h-4 w-4 accent-krent" checked={moveAlong} onChange={(e) => setMoveAlong(e.target.checked)} />
          Ook bij wie al ingepland staat ({following.length})
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton}>
          Opslaan
        </button>
        <button type="button" className={ghostButton} onClick={onClose}>
          Annuleren
        </button>
      </div>
      {error ? <p className="text-xs font-bold text-feest-ink">{error}</p> : null}
    </form>
  );
}

/** The final times of one shift, and a remark for the planner. */
function ShiftForm({ shift, onClose, p }: { shift: RosterShift; onClose: () => void; p: Planner }) {
  const [start, setStart] = useState(shift.start);
  const [end, setEnd] = useState(shift.end);
  // The planner edits their own remark; the status that rides along in the same column stays as it is.
  const [note, setNote] = useState(plainNote(shift.note));
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const from = parseTime(start);
    const to = parseTime(end);
    if (!from || !to) return setError("Vul de tijden in als 7:00 en 9:30.");
    if (minutes(to) <= minutes(from)) return setError("De eindtijd ligt vóór de begintijd.");
    p.save({ id: shift.id, date: shift.date, role: shift.role, part: shift.part, start: from, end: to, name: shift.name, location: shift.location, note: [note.trim(), shift.note.replace(plainNote(shift.note), "").trim()].filter(Boolean).join(" ") });
    onClose();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 pl-[38px]">
      <label className="grid w-[76px] gap-1">
        <span className={fieldLabel}>Van</span>
        <input className={`${inputClass} tabular-nums`} value={start} onChange={(e) => setStart(e.target.value)} inputMode="numeric" autoFocus />
      </label>
      <label className="grid w-[76px] gap-1">
        <span className={fieldLabel}>Tot</span>
        <input className={`${inputClass} tabular-nums`} value={end} onChange={(e) => setEnd(e.target.value)} inputMode="numeric" />
      </label>
      <label className="grid min-w-[160px] flex-1 gap-1">
        <span className={fieldLabel}>Opmerking</span>
        <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bijvoorbeeld: rijdt met Bram mee" maxLength={200} />
      </label>
      <button type="submit" className={primaryButton}>
        Opslaan
      </button>
      <button type="button" className={ghostButton} onClick={onClose}>
        Annuleren
      </button>
      {error ? <p className="basis-full text-xs font-bold text-feest-ink">{error}</p> : null}
    </form>
  );
}

/**
 * Someone who can be planned today, with a button per shift. The shifts they signed up for come in the
 * task colour; when they said "put me where you need me", or are planned by hand, the other shifts too.
 */
function PoolRow({ name, person, lanes, p }: { name: string; person?: Volunteer; lanes: Lane[]; p: Planner }) {
  const planned = plannedDays(p.roster, name);
  const max = person?.planning?.maxShifts ?? 0;
  const signedUp = person ? lanes.some((l) => canDo(person, l)) : false;
  const days = (n: number) => `${n} ${n === 1 ? "dag" : "dagen"}`;
  const line = [
    !person ? "staat niet bij de aanmeldingen" : max ? `${planned} van ${days(max)} ingepland` : planned ? `${days(planned)} ingepland` : "nog niet ingepland",
    person && !signedUp ? "niet opgegeven voor deze dag" : "",
    person?.planning?.flexible ? "inzetbaar waar nodig" : ""
  ].filter(Boolean);

  return (
    <li className={`grid gap-1.5 border-b border-lijn py-2 last:border-0 ${p.drag?.kind === "person" && nameKey(p.drag.name) === nameKey(name) ? "opacity-50" : ""}`}>
      <div className="flex cursor-grab items-center gap-2 active:cursor-grabbing" draggable onDragStart={(e) => p.startDrag(e, { kind: "person", name })} onDragEnd={p.endDrag}>
        <Avatar name={name} size={30} />
        <span className="min-w-0 flex-1">
          {person ? (
            <button type="button" className="block max-w-full truncate text-left text-sm font-bold text-krent underline-offset-4 hover:underline" onClick={() => p.openPerson(name)}>
              {name}
            </button>
          ) : (
            <span className="block truncate text-sm font-bold text-krent">{name}</span>
          )}
          <span className="block text-[11px] text-muted">{capital(line.join(" · "))}</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-1 pl-[38px]">
        {lanes.map((lane) => {
          const label = laneLabel(lane);
          const on = p.roster.some((s) => laneKey(s) === lane.key && nameKey(s.name) === nameKey(name));
          if (on) {
            return (
              <span key={lane.key} className="rounded-full bg-krent px-2.5 py-1 text-[11px] font-bold text-meel">
                <span className="font-serif">✓</span> {label}
              </span>
            );
          }
          const can = person ? canDo(person, lane) : false;
          // Not signed up for this shift: only offered to who is flexible (bezorgen only with a car of their own),
          // or when the planner looked them up.
          const flexible = person?.planning?.flexible && (lane.role !== "autokoerier" || person.planning.driving === "auto");
          if (!can && signedUp && !flexible) return null;
          return (
            <button
              key={lane.key}
              type="button"
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition hover:brightness-95 ${can ? tagClass[taskTag[lane.role]] : "border border-dashed border-lijn-2 text-oliebol hover:bg-vul"}`}
              title={can ? "Heeft zich voor deze dienst aangemeld" : "Niet voor deze dienst aangemeld, wel inzetbaar"}
              aria-label={`${name} inplannen op ${label.toLowerCase()}`}
              onClick={() => p.assign(name, lane)}
            >
              + {label}
            </button>
          );
        })}
      </div>
    </li>
  );
}

/**
 * The day at a glance: what the orders are, and how the people match (planningscall 1 december). The number of
 * orders opens the list behind it, each with a link to the order on Bestellingen (Raquel, 7 december).
 */
function DaySummary({ date, demand, lanes, p }: { date: string; demand: DayDemand; lanes: Lane[]; p: Planner }) {
  const [open, setOpen] = useState(false);
  const staff = (role: "autokoerier" | "inpakken") => {
    const mine = lanes.filter((l) => l.role === role && l.option);
    return {
      needed: mine.reduce((sum, l) => sum + (p.demand(l)?.needed ?? 0), 0),
      planned: p.roster.filter((s) => mine.some((l) => l.key === laneKey(s))).length,
      signedUp: p.persons.filter((v) => mine.some((l) => canDo(v, l))).length
    };
  };
  const couriers = staff("autokoerier");
  const packers = staff("inpakken");
  if (demand.orders === 0) return <p className="mb-4 text-sm text-oliebol">Nog geen bestellingen. Nodig staat op de standaard.</p>;
  // A shortage stands next to the number it is about, as a mark of its own.
  const cell = (label: string, value: string, hint: string, short = 0) => (
    <div>
      <dt className={fieldLabel}>{label}</dt>
      <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-serif text-2xl font-bold tabular-nums leading-tight text-krent">{value}</span>
        {short > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-feest-50 px-2 py-0.5 text-[11px] font-bold text-feest-ink" title={`Er hebben zich ${short} mensen te weinig aangemeld voor de bestellingen van nu.`}>
            <Icon name="warning" className="h-3.5 w-3.5" />
            {short} tekort
          </span>
        ) : null}
      </dd>
      <dd className="text-xs text-muted">{hint}</dd>
    </div>
  );
  const match = (s: { signedUp: number }) => `${s.signedUp} aangemeld`;
  const short = (s: { needed: number; signedUp: number }) => Math.max(0, s.needed - s.signedUp);
  const lines = open ? p.dayOrders(date) : [];
  return (
    <div className="mb-5 border-b border-lijn pb-4">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <div>
          <dt className={fieldLabel}>Bestellingen</dt>
          <dd className="mt-0.5">
            <button
              type="button"
              className="inline-flex items-baseline gap-1.5 rounded-md font-serif text-2xl font-bold tabular-nums leading-tight text-krent underline-offset-4 hover:underline"
              aria-expanded={open}
              aria-controls={`bestellingen-${date}`}
              title={open ? "Verberg de bestellingen van deze dag" : "Welke bestellingen zijn dit?"}
              onClick={() => setOpen(!open)}
            >
              {demand.orders}
              <span className="font-sans text-xs font-bold text-oliebol" aria-hidden="true">
                {open ? "▲" : "▼"}
              </span>
            </button>
          </dd>
          <dd className="text-xs text-muted">{`${formatNumber(demand.pieces)} oliebollen · ${demand.deliveries} bezorgen`}</dd>
        </div>
        {cell("Specials", String(demand.specials), demand.specials ? "elk een eigen bezorger" : "geen bijzondere")}
        {cell("Bezorgers", `${couriers.planned} / ${couriers.needed}`, match(couriers), short(couriers))}
        {cell("Inpakkers", `${packers.planned} / ${packers.needed}`, match(packers), short(packers))}
      </dl>
      {open ? (
        // From sm up one grid for all rows (subgrid), so aantal, soort, special, tijd and bezorger stand in columns
        // whatever a row has; an empty cell keeps its place. On a phone the parts wrap as before.
        <ul
          id={`bestellingen-${date}`}
          className="mt-3 grid gap-y-px rounded-md bg-lijn sm:grid-cols-[minmax(min-content,1fr)_auto_auto_auto_auto_auto] sm:gap-x-3"
          aria-label="Bestellingen van deze dag"
        >
          {lines.map((l) => (
            <li
              key={l.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-papier px-3 py-2 text-sm first:rounded-t-md last:rounded-b-md sm:col-span-full sm:grid sm:grid-cols-subgrid"
            >
              <a className="min-w-[140px] flex-1 font-bold text-krent underline-offset-4 hover:underline sm:min-w-0" href={`#/orders?order=${encodeURIComponent(l.id)}`} title={`Open ${l.id} op Bestellingen`}>
                {l.name}
              </a>
              <span className="whitespace-nowrap text-right tabular-nums text-krent">{formatNumber(l.pieces)} bollen</span>
              <span className="flex">
                <Badge tone={l.delivery ? "neutral" : "zacht"}>{l.delivery ? "Bezorgen" : l.popup ? "Gaat mee" : "Afhalen"}</Badge>
              </span>
              <span className="flex flex-wrap items-center gap-1.5 empty:hidden sm:empty:flex">
                {l.popup ? <Badge tone="aandacht">Pop-upvoorraad</Badge> : null}
                {l.special ? <Tag>✦ Special</Tag> : null}
              </span>
              <span className="text-xs tabular-nums text-muted empty:hidden sm:empty:block">{l.time}</span>
              <span className={`text-xs empty:hidden sm:empty:block ${l.courier ? "text-krent" : "text-gouwe-ink"}`}>{l.delivery ? (l.courier ? `bezorger: ${l.courier}` : "nog geen bezorger") : null}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
