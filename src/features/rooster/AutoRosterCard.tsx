import { useMemo, useState } from "react";
import { Avatar } from "../../components/Avatar";
import { Badge, Tag, taskTag, fieldLabel, ghostButton, primaryButton, secondaryButton, toast } from "../../components/ui";
import { proposeRoster, type Pick } from "./autoRoster";
import type { Planner } from "./planner";
import { laneLabel, newShift, type Lane, type RosterDay } from "./roster";

const pickKey = (pick: Pick) => `${pick.lane.key}|${pick.name}`;

/**
 * From orders to a rooster in one go: per day with orders how many bezorgers and inpakkers the orders
 * ask for, who of the people that signed up fits best, and where we are short. The planner takes the
 * proposal over, or leaves names out first.
 */
export function AutoRosterCard({ days, lanes, p, onPickDay, onClose, single = false }: { days: RosterDay[]; lanes: Lane[]; p: Planner; onPickDay: (date: string) => void; onClose: () => void; single?: boolean }) {
  const open = true;
  const [dropped, setDropped] = useState<string[]>([]);
  const [round, setRound] = useState(0);
  const setOpen = (_: boolean) => onClose();

  const plans = useMemo(
    () => (open ? proposeRoster({ lanes: lanes.filter((l) => l.date >= p.today), asked: (lane) => p.demand(lane)?.needed ?? 0, roster: p.roster, persons: p.persons, shuffle: round }) : []),
    [open, lanes, p, round]
  );
  // Only shifts where something is to do: someone to plan, or people missing.
  const shown = plans.filter((plan) => plan.picks.length > 0 || plan.missing > 0);
  const picks = shown.flatMap((plan) => plan.picks).filter((pick) => !dropped.includes(pickKey(pick)));
  const short = shown.filter((plan) => plan.missing > 0);
  const dayOf = (date: string) => days.find((d) => d.iso === date);

  function apply() {
    // The number "nodig" follows the orders, so the week counts against what is really asked.
    const needed = shown.filter((plan) => plan.lane.needed !== plan.asked).map((plan) => ({ date: plan.lane.date, role: plan.lane.role, part: plan.lane.part, needed: plan.asked }));
    if (needed.length) p.setNeeded(needed);
    for (const pick of picks) p.save(newShift(pick.lane, pick.name));
    toast(`${picks.length} ${picks.length === 1 ? "dienst" : "diensten"} ingepland.`);
    setOpen(false);
    setDropped([]);
  }

  return (
    <div className="mb-4 grid gap-3 rounded-md bg-gouwe-50 p-4">
      <p className={fieldLabel}>Voorstel{single ? " voor deze dag" : " voor deze week"}</p>
      {!open ? null : shown.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-kerst-ink">{lanes.some((l) => (p.demand(l)?.needed ?? 0) > 0) ? "✓ Er staat al genoeg volk voor de bestellingen van nu." : "Nog geen bestellingen om op in te delen."}</p>
          <button type="button" className={ghostButton} onClick={() => setOpen(false)}>
            Sluiten
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          <ul className="grid">
            {shown.map((plan) => {
              const day = dayOf(plan.lane.date);
              const demand = p.demand(plan.lane);
              const kept = plan.picks.filter((pick) => !dropped.includes(pickKey(pick)));
              const missing = plan.missing + (plan.picks.length - kept.length);
              return (
                <li key={plan.lane.key} className="grid gap-2 border-b border-lijn-2 py-3 first:pt-0 last:border-0 last:pb-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-oliebol">
                    {single ? null : (
                      <button type="button" className="font-bold text-krent underline-offset-4 hover:underline" onClick={() => onPickDay(plan.lane.date)}>
                        {day ? day.label : plan.lane.date}
                      </button>
                    )}
                    <Tag tone={taskTag[plan.lane.role]}>{laneLabel(plan.lane)}</Tag>
                    <span>
                      <b className="tabular-nums text-krent">{plan.asked}</b> nodig{demand ? ` (${demand.why})` : ""}
                      {plan.planned ? `, ${plan.planned} ${plan.planned === 1 ? "staat" : "staan"} er al` : ""}
                    </span>
                    {missing > 0 ? <Badge tone="probleem">! {missing} tekort</Badge> : null}
                  </p>
                  {plan.picks.length > 0 ? (
                    <ul className="flex flex-wrap gap-x-5 gap-y-2">
                      {plan.picks.map((pick) => {
                        const out = dropped.includes(pickKey(pick));
                        return (
                          <li key={pick.name} className={`flex items-center gap-2 ${out ? "opacity-50" : ""}`}>
                            <Avatar name={pick.name} size={28} />
                            <span className="min-w-0">
                              <span className={`block text-sm font-bold text-krent ${out ? "line-through" : ""}`}>{pick.name}</span>
                              <span className="block text-[11px] text-muted">{pick.why}</span>
                            </span>
                            <button
                              type="button"
                              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-base font-bold text-oliebol hover:bg-vul hover:text-krent"
                              aria-label={out ? `${pick.name} toch meenemen` : `${pick.name} niet meenemen`}
                              title={out ? "Toch meenemen" : "Niet meenemen"}
                              onClick={() => setDropped((list) => (out ? list.filter((k) => k !== pickKey(pick)) : [...list, pickKey(pick)]))}
                            >
                              {out ? "+" : "×"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted">Niemand meer vrij die zich hiervoor aanmeldde.</p>
                  )}
                </li>
              );
            })}
          </ul>
          {short.length > 0 ? (
            <p className="text-xs text-oliebol">
              <span className={fieldLabel}>Tekort</span> Te weinig aanmeldingen op {short.length} {short.length === 1 ? "dienst" : "diensten"}.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={primaryButton} disabled={picks.length === 0} onClick={apply}>
              Neem over · {picks.length} {picks.length === 1 ? "dienst" : "diensten"}
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                setRound(round + 1);
                setDropped([]);
              }}
              title="Wie de minste dagen kan, gaat nog steeds voor; tussen gelijken wisselt de keuze."
            >
              ↻ Schud opnieuw
            </button>
            <button
              type="button"
              className={ghostButton}
              onClick={() => {
                setOpen(false);
                setDropped([]);
              }}
            >
              Laat maar
            </button>

          </div>
        </div>
      )}
    </div>
  );
}
