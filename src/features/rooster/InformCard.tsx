import { Avatar } from "../../components/Avatar";
import { useState } from "react";
import { ConfirmPanel, CopyButton, Icon, chipButton, ghostButton, secondaryButton, toast } from "../../components/ui";
import type { RosterShift } from "../../types/dashboard";
import type { Planner, Via } from "./planner";
import { laneLabel, nameKey, type RosterDay } from "./roster";

/**
 * Who is planned and knows nothing yet (planningscall 1 december): after every round of planning only
 * the new people get a message, one per person for all their new days. Opening the message sets them
 * on "ingelicht"; who already was, is not in this list.
 */
export function InformCard({ days, p, onPickDay }: { days: RosterDay[]; p: Planner; onPickDay: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const coming = p.roster.filter((s) => s.date >= p.today);
  const fresh = coming.filter((s) => p.status(s).step === 0);
  const byPerson = new Map<string, RosterShift[]>();
  for (const s of fresh) byPerson.set(nameKey(s.name), [...(byPerson.get(nameKey(s.name)) ?? []), s]);
  const rows = [...byPerson.values()].map((shifts) => shifts.sort((a, b) => a.date.localeCompare(b.date))).sort((a, b) => a[0].date.localeCompare(b[0].date) || a[0].name.localeCompare(b[0].name, "nl"));
  const dayLabel = (date: string) => {
    const d = days.find((x) => x.iso === date);
    return d ? `${d.weekday} ${d.day} ${d.month.slice(0, 3)}` : date;
  };

  function told(shifts: RosterShift[], via: Via) {
    p.mark(shifts, { informed: via });
    toast(`${shifts[0].name} staat op ingelicht.`);
  }

  if (rows.length === 0) return null;
  return (
    <div className="grid gap-2">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-oliebol">
        <span>
          <b className="tabular-nums text-krent">{rows.length}</b> nog niet ingelicht
        </span>
        <button type="button" className={chipButton} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Verberg" : "Laat zien"}
        </button>
        <button type="button" className={`${chipButton} !bg-krent !text-meel`} disabled={p.mailing} onClick={() => setConfirm(true)}>
          <Icon name="mail" className="h-3.5 w-3.5" />
          {p.mailing ? "Mailen…" : `Mail ze alle ${rows.length}`}
        </button>
      </p>
      {confirm ? (
        <ConfirmPanel
          confirmLabel="Ja, verstuur de mails"
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            p.mailNew();
          }}
        >
          <p>
            Er gaat een mail naar <b>{rows.map((r) => r[0].name).join(", ")}</b> met de dagen waarop ze zijn ingepland, zonder route. Daarna staan ze op ingelicht. Wie geen e-mailadres heeft, krijgt niets; die zie je daarna nog in deze lijst.
          </p>
        </ConfirmPanel>
      ) : null}
      {!open ? null : (
        <ul className="grid">
          {rows.map((shifts) => {
            const name = shifts[0].name;
            const m = p.notice(name, shifts);
            return (
              <li key={nameKey(name)} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-lijn py-2 last:border-0">
                <Avatar name={name} size={30} />
                <span className="min-w-[180px] flex-1">
                  <button type="button" className="block text-left text-sm font-bold text-krent underline-offset-4 hover:underline" onClick={() => p.openPerson(name)}>
                    {name}
                  </button>
                  <span className="block text-xs text-muted">
                    {shifts.map((s, i) => (
                      <span key={s.id}>
                        {i > 0 ? " · " : ""}
                        <button type="button" className="underline-offset-4 hover:underline" onClick={() => onPickDay(s.date)}>
                          {dayLabel(s.date)} {laneLabel(s).toLowerCase()}
                        </button>
                      </span>
                    ))}
                    {m.hasPhone ? "" : " · geen telefoonnummer bekend"}
                  </span>
                </span>
                <a className={`${secondaryButton} min-h-[36px] px-3 py-1`} href={m.whatsapp} target="_blank" rel="noreferrer" onClick={() => told(shifts, "whatsapp")} aria-label={`Open WhatsApp met het bericht voor ${name}`}>
                  <Icon name="whatsapp" />
                  Stuur via WhatsApp
                </a>
                {m.mail ? (
                  <a className={`${secondaryButton} min-h-[36px] px-3 py-1`} href={m.mail} onClick={() => told(shifts, "mail")} aria-label={`Open een mail met het bericht voor ${name}`}>
                    <Icon name="mail" />
                    Stuur via mail
                  </a>
                ) : null}
                <CopyButton text={m.message} label="Kopieer" done="Gekopieerd" className={ghostButton} />
                <button type="button" className={chipButton} onClick={() => told(shifts, "")}>
                  Weet het al
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
