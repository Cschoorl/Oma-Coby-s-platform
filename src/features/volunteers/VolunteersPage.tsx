import { useMemo, useState } from "react";
import { backend, type AnonymizeResult, type Session } from "../../data/backend";
import type { DashboardState, Volunteer, VolunteerRole } from "../../types/dashboard";
import { ACTIVE_ROLES, volunteerRoleLabel } from "../../types/dashboard";
import { Card, CopyButton, EmptyState, Icon, Notice, SectionTitle, Segmented, StatStrip, dangerButton, fieldLabel, formatDayLabel, ghostButton, inputClass, secondaryButton, toast } from "../../components/ui";
import { Drawer } from "../../components/Drawer";
import { firstName } from "../../components/Avatar";
import { appLink, navigate } from "../../lib/router";
import { patches } from "../../lib/patches";
import type { Patch } from "../../lib/useDashboard";
import { shiftsOf } from "../rooster/roster";
import { dayTasks, daysOf, planningDays } from "./availability";
import { AvailabilityMatrix, DayRoster, PersonDetails, PersonHeader, TaskLegend, shortRole } from "./PlanningViews";

type RoleFilter = VolunteerRole | "alle";
type Sort = "naam" | "dagen";

interface VolunteersPageProps {
  state: DashboardState;
  session: Session;
  run: (change: () => Promise<unknown>, patch?: Patch) => Promise<void>;
}

/**
 * Beheer's planning overview, after rostering tools like Eitje: a row per volunteer, a column per
 * day, the staffing per day on top. Click a name for everything about that person, a day for who can.
 */
export function VolunteersPage({ state, session, run }: VolunteersPageProps) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<RoleFilter>("alle");
  const [sort, setSort] = useState<Sort>("naam");
  const [person, setPerson] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const off = state.volunteersOff ?? [];

  /** Wrong task or days: the signup opens in the signup form, filled in as it is, for beheer to change. */
  async function editSignup(v: Volunteer) {
    setBusy(true);
    setError(null);
    try {
      const token = await backend.volunteerEditToken(session, v.id, v.name);
      navigate(`/aanmelden?wijzig=${encodeURIComponent(token)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Openen mislukt.");
    } finally {
      setBusy(false);
    }
  }

  /** Signed up twice, or dropped out: the signup goes off (or on again). The row stays in the Sheet. */
  async function setActive(v: Volunteer, active: boolean) {
    setBusy(true);
    setError(null);
    try {
      await run(() => backend.setVolunteerActive(session, v.id, v.name, active), patches.volunteerActive(v.id, active));
      setPerson(null);
      toast(active ? `${v.name} doet weer mee.` : `${v.name} staat uit. Weer aanzetten kan onderaan bij Uitgezet.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opslaan mislukt.");
    } finally {
      setBusy(false);
    }
  }

  const days = useMemo(() => planningDays(state.volunteers), [state.volunteers]);
  // Only the tasks of this season: the fietskoerier is gone, also for answers from an earlier form.
  const roles = ACTIVE_ROLES;
  const shownRoles = role === "alle" ? roles : [role];
  const roster = state.roster ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.volunteers
      // "Alles" really is everyone, also who chose no task of this season.
      .filter((v) => role === "alle" || v.roles[role].wants)
      .filter((v) => !q || [v.name, v.city, v.address ?? "", v.phone, v.email, v.remark].some((x) => x.toLowerCase().includes(q)))
      .sort((a, b) => (sort === "dagen" ? daysOf(b).length - daysOf(a).length : 0) || a.name.localeCompare(b.name, "nl"));
  }, [state.volunteers, query, role, sort]);

  const count = (r: VolunteerRole) => state.volunteers.filter((v) => v.roles[r].wants).length;
  const shortDays = days.filter((d) => dayTasks(state.volunteers, d.key).some((t) => t.moments.length > 0 && t.status === "weinig")).length;
  const signupLink = appLink("/aanmelden");
  const openPerson = state.volunteers.find((v) => v.id === person) ?? null;
  const openDay = days.find((d) => d.key === day) ?? null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <StatStrip
        items={[
          { label: "Aanmeldingen", value: state.volunteers.length },
          ...ACTIVE_ROLES.map((r) => ({ label: volunteerRoleLabel[r], value: count(r) })),
          { label: "Krappe dagen", value: shortDays, hint: shortDays ? "een taak met minder dan de helft" : "overal genoeg mensen" }
        ]}
      />

      <Card>
        <SectionTitle
          title="Wie kan wanneer"
          subtitle="Eén rij per vrijwilliger, één kolom per dag. Klik een naam voor alle dagen, diensten en gegevens, of een dag voor wie er kan."
          action={<CopyButton text={signupLink} label="Kopieer aanmeldlink" done="Aanmeldlink gekopieerd" />}
        />
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className={`${inputClass} pl-9`} type="search" placeholder="Zoek op naam of woonplaats" aria-label="Zoek vrijwilligers" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <Segmented
            label="Taak"
            value={role}
            onChange={setRole}
            options={[["alle", "Alles"] as [RoleFilter, string], ...roles.map((r) => [r, shortRole[r], count(r)] as [RoleFilter, string, number])]}
          />
          <Segmented
            label="Volgorde"
            value={sort}
            onChange={setSort}
            options={[
              ["naam", "A–Z"],
              ["dagen", "Meeste dagen"]
            ]}
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="Geen vrijwilligers in deze selectie." text="Kies een andere taak of zoek op een andere naam." />
        ) : (
          <AvailabilityMatrix
            volunteers={filtered}
            everyone={state.volunteers}
            days={days}
            roles={shownRoles}
            roster={roster}
            selectedPerson={person ?? undefined}
            selectedDay={day ?? undefined}
            onPerson={(v) => {
              setDay(null);
              setPerson(v.id);
            }}
            onDay={(d) => {
              setPerson(null);
              setDay(d);
            }}
          />
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <TaskLegend roles={roles} />
          <p className="text-xs text-muted">
            Bovenaan per taak wie er kunnen tegenover wie er nodig zijn; <b className="font-serif text-kerst-ink">✓</b> is genoeg. Een blokje is beschikbaarheid, met <b className="font-serif text-kerst-ink">✓</b> staat iemand
            in het rooster.
          </p>
        </div>
      </Card>

      {error ? <Notice tone="error">{error}</Notice> : null}
      {off.length > 0 ? <OffCard list={off} busy={busy} onBack={(v) => void setActive(v, true)} /> : null}

      <PrivacyCard session={session} run={run} />

      {openPerson ? (
        <Drawer title={openPerson.name} header={<PersonHeader v={openPerson} />} onClose={() => setPerson(null)}>
          <PersonDetails
            v={openPerson}
            days={days}
            shifts={shiftsOf(roster, openPerson.name)}
            onDay={(d) => {
              setPerson(null);
              setDay(d);
            }}
          />
          <PersonActions v={openPerson} busy={busy} onEdit={() => void editSignup(openPerson)} onSwitch={() => void setActive(openPerson, false)} />
        </Drawer>
      ) : null}
      {openDay ? (
        <Drawer title={openDay.label} onClose={() => setDay(null)}>
          <DayRoster
            volunteers={state.volunteers}
            day={openDay.key}
            roster={roster}
            onPerson={(v) => {
              setDay(null);
              setPerson(v.id);
            }}
          />
        </Drawer>
      ) : null}
    </div>
  );
}

/** "aangemeld 1 okt" from the Sheet's time stamp ("2026-10-01 10:00:00"); nothing without one. */
function signedUpOn(v: Volunteer): string {
  return v.createdAt ? `aangemeld ${formatDayLabel(v.createdAt.slice(0, 10))}` : "";
}

/**
 * What beheer can do with one signup (Raquel, 7 december): change it (wrong task or days; the signup form opens
 * filled in, the volunteer gets the usual "je wijziging is binnen" mail) or switch it off (signed up twice, dropped out).
 */
function PersonActions({ v, busy, onEdit, onSwitch }: { v: Volunteer; busy: boolean; onEdit: () => void; onSwitch: () => void }) {
  const days = daysOf(v).length;
  const first = firstName(v.name);
  return (
    <div className="mt-5 grid gap-4 border-t border-lijn pt-4">
      <div>
        <p className="text-sm text-krent">
          Verkeerde taak of dagen? <b>Aanmelding aanpassen</b> opent de aanmelding zoals {first} die invulde; je wijzigt wat nodig is en slaat op. {first} krijgt
          daarna dezelfde mail als bij een eigen wijziging.
        </p>
        <button type="button" className={`${secondaryButton} mt-3`} disabled={busy} onClick={onEdit}>
          Aanmelding aanpassen
        </button>
      </div>
      <div>
        <p className="text-sm text-krent">
          Dubbel aangemeld of toch niet beschikbaar? Uitzetten haalt {first} uit Vrijwilligers, het Rooster, Routes en de roostermail. De aanmelding blijft in de
          Sheet staan en is onderaan deze pagina bij <b>Uitgezet</b> weer aan te zetten. Diensten die al op het Rooster staan, blijven staan.
        </p>
        <p className="mt-1 text-xs text-muted">
          Deze aanmelding: {days} {days === 1 ? "dag" : "dagen"}.
        </p>
        <button type="button" className={`${dangerButton} mt-3`} disabled={busy} onClick={onSwitch}>
          Aanmelding uitzetten
        </button>
      </div>
    </div>
  );
}

/** The signups beheer switched off, each with the button to switch it on again. */
function OffCard({ list, busy, onBack }: { list: Volunteer[]; busy: boolean; onBack: (v: Volunteer) => void }) {
  return (
    <Card>
      <SectionTitle title={`Uitgezet (${list.length})`} subtitle="Aanmeldingen die beheer heeft uitgezet: dubbel aangemeld of toch niet beschikbaar. Ze tellen nergens mee, maar staan nog in de Sheet." />
      <ul className="mt-3 divide-y divide-lijn text-sm">
        {list.map((v) => {
          const days = daysOf(v).length;
          return (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <b className="text-krent">{v.name}</b>
                <span className="text-muted">
                  {v.city ? ` · ${v.city}` : ""} · {days} {days === 1 ? "dag" : "dagen"}
                  {signedUpOn(v) ? ` · ${signedUpOn(v)}` : ""}
                </span>
              </span>
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => onBack(v)}>
                Weer aanzetten
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** After the action: remove personal data as promised in the consent text. Asks to type a word first. */
function PrivacyCard({ session, run }: { session: Session; run: (change: () => Promise<unknown>) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnonymizeResult | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      let out: AnonymizeResult | null = null;
      await run(async () => {
        out = await backend.anonymize(session, confirm.trim());
      });
      setResult(out);
      setOpen(false);
      setConfirm("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verwijderen mislukt.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card tone="danger">
      <SectionTitle
        title="Na de actie: persoonsgegevens verwijderen (AVG)"
        subtitle="Wist alle aanmeldingen van vrijwilligers, de namen, telefoonnummers, e-mailadressen, adressen en opmerkingen van klanten, IBANs, routes en de bonfoto's in Drive. Aantallen en bedragen blijven staan voor de cijfers van volgend jaar."
      />
      {result ? (
        <Notice tone="success">
          Klaar: {result.volunteers} aanmeldingen verwijderd, {result.orders} bestellingen geanonimiseerd, {result.costs} declaraties zonder naam en IBAN, {result.receipts} bonfoto's naar de prullenbak.
        </Notice>
      ) : null}
      {!open ? (
        <button type="button" className={dangerButton} onClick={() => setOpen(true)}>
          Persoonsgegevens verwijderen…
        </button>
      ) : (
        <div className="grid gap-2">
          <Notice tone="warning">Dit kan niet ongedaan worden gemaakt. Doe dit pas als alles is bezorgd en uitbetaald. Maak eventueel eerst een kopie van de Sheet.</Notice>
          <label className="grid gap-1 text-sm">
            <span className={fieldLabel}>Typ VERWIJDER om te bevestigen</span>
            <input className={`${inputClass} max-w-xs`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-feest-ink px-4 py-2 text-sm font-bold text-meel hover:bg-feest-hover disabled:cursor-not-allowed disabled:opacity-40" disabled={busy || confirm.trim() !== "VERWIJDER"} onClick={() => void go()}>
              {busy ? "Bezig…" : "Definitief verwijderen"}
            </button>
            <button type="button" className={ghostButton} disabled={busy} onClick={() => setOpen(false)}>
              Annuleren
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
