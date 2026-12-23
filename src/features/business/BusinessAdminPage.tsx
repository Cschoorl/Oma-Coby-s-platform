import { useState, type ReactNode } from "react";
import { backend, type Session } from "../../data/backend";
import { emptyMeta, type DashboardState, type OrderMeta } from "../../types/dashboard";
import type { BusinessOrder, BusinessStatus } from "../../types/business";
import { Badge, Card, ConfirmPanel, CopyButton, EmptyState, Icon, Note, Notice, Segmented, StatStrip, fieldLabel, formatEuro, formatNumber, inputClass, primaryButton, secondaryButton, textAction, toast, type BadgeTone } from "../../components/ui";
import { Drawer } from "../../components/Drawer";
import { BUSINESS_DEFAULTS, BUSINESS_LARGE } from "../../config";
import { appLink } from "../../lib/router";
import { areaName, businessToOrder, longDay, momentLabel, pakketName, sourceLabel } from "./business";
import { patches } from "../../lib/patches";
import type { Patch } from "../../lib/useDashboard";
import { specialReasons } from "../routes/specials";
import { impactOf, linkedinText, openCertificate } from "./impact";
import { CustomerMail, needsCustomerMail } from "./CustomerMail";

const occasionLabel = { borrel: "Borrel", event: "Event", relatiegeschenk: "Relatiegeschenk" } as const;

/*
 * Beheer: de zakelijke aanvragen van het bestelformulier. Elke aanvraag nakijken en bevestigen
 * (dan staat hij als order in Bestellingen, Inpakken en Routes) of afwijzen met een reden.
 */

type Filter = BusinessStatus | "alles";

const statusBadge: Record<BusinessStatus, [BadgeTone, string]> = {
  nieuw: ["aandacht", "~ Nieuw"],
  bevestigd: ["klaar", "✓ Bevestigd"],
  afgewezen: ["probleem", "× Afgewezen"]
};

/** Dagen tot de leverdag, afgerond naar boven. */
function daysUntil(date: string): number {
  return Math.ceil((new Date(`${date}T09:00:00`).getTime() - Date.now()) / 86400000);
}

/** Wat beheer moet weten voordat ze bevestigen. Altijd met woord, nooit alleen kleur. */
function flags(b: BusinessOrder, meta: OrderMeta = emptyMeta): Array<[BadgeTone, string]> {
  const out: Array<[BadgeTone, string]> = [];
  if (b.fulfilment === "donatie") return [["zacht", "Alleen Partypot"]];
  const days = daysUntil(b.date);
  // Confirmed here, but the customer has heard nothing yet; only while the day is still to come.
  if (days >= 0 && needsCustomerMail(b, meta)) out.push(meta.confirmationError ? ["probleem", "! Mail mislukt"] : ["aandacht", "~ Klant nog mailen"]);
  if (b.status === "nieuw" && days <= 3) out.push(["probleem", days <= 0 ? "! Dag is voorbij" : `! Over ${days} ${days === 1 ? "dag" : "dagen"}`]);
  if (b.fulfilment === "afhalen") out.push(["aandacht", "~ Afhalen"]);
  if (b.withRaisins > BUSINESS_LARGE || b.withoutRaisins > BUSINESS_LARGE) out.push(["aandacht", `~ Meer dan ${formatNumber(BUSINESS_LARGE)}`]);
  if (b.moment === "voor10" && b.fulfilment !== "bezorgen") out.push(["aandacht", "~ Vóór 10:00 aangevraagd"]);
  if (b.pakket === "feest") out.push(["aandacht", "~ Feest: band nog regelen"]);
  // A fixed early time, too big, too far or in the inner city: on Routes this one stands apart and gets a courier of its own.
  if (b.fulfilment === "bezorgen") for (const r of specialReasons(businessToOrder(b), b)) out.push(["aandacht", `~ Special: ${r.label.toLowerCase()} (${r.detail})`]);
  if (b.remark) out.push(["zacht", "Opmerking"]);
  return out;
}

type Run = (change: () => Promise<unknown>, patch?: Patch) => Promise<void>;

export function BusinessAdminPage({ state, session, run }: { state: DashboardState; session: Session; run: Run }) {
  const [filter, setFilter] = useState<Filter>("nieuw");
  const [openId, setOpenId] = useState<string | null>(null);
  const all = [...state.business].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const count = (s: BusinessStatus) => all.filter((b) => b.status === s).length;
  const visible = filter === "alles" ? all : all.filter((b) => b.status === filter);
  const confirmed = all.filter((b) => b.status === "bevestigd");
  const open = all.find((b) => b.id === openId) ?? null;
  const link = appLink("/bestellen");

  return (
    <>
      <StatStrip
        items={[
          { label: "Nieuw", value: count("nieuw"), hint: "nog nakijken" },
          { label: "Bevestigd", value: confirmed.length, hint: "staan in Bestellingen" },
          { label: "Oliebollen", value: formatNumber(confirmed.reduce((s, b) => s + b.totals.oliebollen, 0)), hint: "bevestigd" },
          { label: "Omzet", value: formatEuro(confirmed.reduce((s, b) => s + b.totals.total, 0)), hint: "bevestigd, incl. btw" }
        ]}
      />

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className={fieldLabel}>Het bestelformulier</p>
          <p className="truncate text-sm text-oliebol">{link}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={link} label="Kopieer link" />
          <a className={secondaryButton} href="#/bestellen" target="_blank" rel="noreferrer">
            Bekijk formulier
          </a>
        </div>
      </Card>

      <section className="grid gap-3">
        <Segmented
          label="Toon aanvragen"
          value={filter}
          onChange={setFilter}
          options={[
            ["nieuw", "Nieuw", count("nieuw")],
            ["bevestigd", "Bevestigd", count("bevestigd")],
            ["afgewezen", "Afgewezen", count("afgewezen")],
            ["alles", "Alles", all.length]
          ]}
        />
        {visible.length === 0 ? (
          <EmptyState
            title={filter === "nieuw" ? "Alles is nagekeken." : "Niets in deze selectie."}
            text={all.length === 0 ? "Nog geen zakelijke aanvragen. Deel de link van het bestelformulier met je zakelijke klanten." : undefined}
          />
        ) : (
          <Card className="grid p-0 sm:p-0">
            <ul className="divide-y divide-lijn">
              {visible.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => setOpenId(b.id)} className="grid w-full gap-2 px-4 py-3.5 text-left transition hover:bg-vul sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)] sm:items-center sm:gap-4 sm:px-5">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <b className="truncate text-krent">{b.company}</b>
                        <span className="text-xs tabular-nums text-muted">{b.id}</span>
                      </span>
                      <span className="block truncate text-sm text-oliebol">
                        {b.contact} · {b.fulfilment === "bezorgen" ? `${b.street}, ${b.city}` : b.fulfilment === "donatie" ? "Alleen een donatie" : "Afhalen"}
                      </span>
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block font-bold text-krent">{b.date ? longDay(b.date) : "Geen bezorging"}</span>
                      <span className="block tabular-nums text-oliebol">
                        {b.fulfilment === "donatie" ? (
                          `${formatEuro(b.totals.donation)} in de Partypot`
                        ) : (
                          <>
                            {b.pakket ? `${pakketName(b.pakket)} · ` : ""}
                            {formatNumber(b.withRaisins)} MET · {formatNumber(b.withoutRaisins)} ZONDER
                          </>
                        )}
                      </span>
                    </span>
                    {/* Fixed column widths, so day, labels and amount line up from row to row; the labels wrap, the amount stays right. */}
                    <span className="flex min-w-0 items-center justify-between gap-3 sm:justify-end">
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5 sm:justify-end">
                        {flags(b, state.meta[b.id]).map(([tone, text]) => (
                          <Badge key={text} tone={tone}>
                            {text}
                          </Badge>
                        ))}
                        {filter === "alles" ? <Badge tone={statusBadge[b.status][0]}>{statusBadge[b.status][1]}</Badge> : null}
                      </span>
                      <span className="w-[6.5rem] shrink-0 text-right font-serif text-lg font-bold tabular-nums text-krent">{formatEuro(b.fulfilment === "donatie" ? b.totals.invoice : b.totals.total)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {open ? <BusinessDrawer key={open.id} order={open} meta={state.meta[open.id] ?? emptyMeta} session={session} run={run} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

function Rows({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid gap-2 text-sm">
      {rows
        .filter(([, v]) => v !== "" && v !== null && v !== undefined)
        .map(([label, value]) => (
          <div key={label} className="grid grid-cols-[130px_minmax(0,1fr)] gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 break-words text-krent">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h3 className={fieldLabel}>{title}</h3>
      {children}
    </section>
  );
}

function BusinessDrawer({ order: b, meta, session, run, onClose }: { order: BusinessOrder; meta: OrderMeta; session: Session; run: Run; onClose: () => void }) {
  const [asking, setAsking] = useState<"bevestigen" | "afwijzen" | null>(null);
  // Confirmed in this drawer just now: the mail to the customer is the next step.
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = b.totals;
  // Bij Feestpartner twee tarieven (oliebollen en feest); dan noemen we ze allebei.
  const vatLabel = t.party
    ? `Btw ${Math.round(BUSINESS_DEFAULTS.vatRate * 100)}% en ${Math.round(BUSINESS_DEFAULTS.party.vatRate * 100)}%`
    : `Btw ${Math.round((t.subtotal ? t.vat / t.subtotal : BUSINESS_DEFAULTS.vatRate) * 100)}%`;

  async function setStatus(status: BusinessStatus, why = "") {
    setBusy(true);
    setError("");
    try {
      // The screen shows the new status right away (also in Bestellingen, Inpakken and Routes); the Sheet follows.
      const saved = run(() => backend.setBusinessStatus(session, b.id, status, why), patches.businessStatus(b.id, status, why, session.name));
      setAsking(null);
      setJustConfirmed(status === "bevestigd");
      await saved;
      if (status === "bevestigd") toast(b.totals.oliebollen > 0 ? `Bevestigd. Verstuur nu de bevestiging naar ${b.company}.` : `Bevestigd. ${b.company} is verwerkt.`);
    } catch (err) {
      // The status on screen falls back by itself; say so, also when the drawer was closed in the meantime.
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast(`Niet opgeslagen: ${b.company} is weer ${b.status}. ${message}`);
    } finally {
      setBusy(false);
    }
  }

  const declineMail = `mailto:${b.email}?subject=${encodeURIComponent(`Je bestelling ${b.id} bij Oma Coby's Oliebollenbar`)}&body=${encodeURIComponent(
    `Beste ${b.contact.split(" ")[0]},\n\nDankjewel voor je bestelling ${b.id}. Helaas kunnen we deze zo niet leveren: ${b.reason || reason}\n\nHartelijke groet,\nOma Coby's Oliebollenbar`
  )}`;

  return (
    <Drawer
      title={b.company}
      onClose={onClose}
      header={
        <div className="grid gap-1">
          <h2 className="font-serif text-xl font-bold leading-tight text-krent">{b.company}</h2>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="tabular-nums">{b.id}</span>
            <Badge tone={statusBadge[b.status][0]}>{statusBadge[b.status][1]}</Badge>
            <span>binnen {b.createdAt.slice(0, 16)}</span>
          </p>
        </div>
      }
    >
      {flags(b, meta).length ? (
        <div className="flex flex-wrap gap-1.5">
          {flags(b, meta).map(([tone, text]) => (
            <Badge key={text} tone={tone}>
              {text}
            </Badge>
          ))}
        </div>
      ) : null}

      <Block title="Bestelling">
        <Rows
          rows={[
            ["Pakket", pakketName(b.pakket)],
            ["Gasten", b.pakket === "feest" ? `± ${formatNumber(b.guests)}` : ""],
            ["MET krenten", formatNumber(b.withRaisins)],
            ["ZONDER krenten", formatNumber(b.withoutRaisins)],
            ["TOTAAL", <b>{formatNumber(t.oliebollen)} oliebollen</b>],
            ["Waarvoor", b.occasion ? occasionLabel[b.occasion] : ""],
            ["Partypot", t.donation ? `${formatEuro(t.donation)} bijdrage aan de Partypot` : ""],
            // Flyers vragen we niet meer; alleen oude aanvragen hebben ze nog.
            ["Flyers", b.flyers ? "Ja, graag" : ""]
          ]}
        />
      </Block>

      <Block title="Naam en herkomst">
        <Rows
          rows={[
            ["Wall of fame", b.wallOfFame ? "✓ Mag, zonder bedragen" : "Nee"],
            ["Certificaat", b.certificate ? `✓ Op naam van ${b.certificateName || b.company}` : "Nee"],
            ["LinkedIn-badge", b.linkedin ? "✓ Graag" : "Nee"],
            ["Volgend jaar", b.multiYear ? "✓ Wil vaste partner worden voor meerdere jaren: neem contact op" : b.remindNextYear ? "✓ Herinner ons volgend jaar" : "Nee"],
            ["Gevonden via", b.source ? sourceLabel[b.source] : ""],
            ["Ambassadeur", b.ambassador],
            ["Link", b.via ? `?via=${b.via}` : ""]
          ]}
        />
      </Block>

      {b.fulfilment === "donatie" ? null : (
      <Block title={b.fulfilment === "bezorgen" ? "Bezorgen" : "Afhalen"}>
        <Rows
          rows={
            b.fulfilment === "bezorgen"
              ? [
                  ["Dag", longDay(b.date)],
                  ["Moment", b.moment === "voor10" ? <>{momentLabel[b.moment]}{b.noSurcharge ? " (toeslag uit)" : ""}<br /><span className="text-xs text-muted">Laat binnen 2 werkdagen weten of het lukt. Lukt het niet? Haal de toeslag eraf.</span></> : momentLabel[b.moment]],
                  ["Adres", <>{b.street}<br />{b.postalCode} {b.city}</>],
                  [
                    "Bezorgkosten",
                    b.noDeliveryFee ? (
                      "Uit: gratis bezorgen"
                    ) : !b.area ? (
                      ""
                    ) : b.totals.deliveryLater ? (
                      <>
                        {areaName(b.area)}: {formatEuro(b.totals.delivery)} plus kilometers,{" "}
                        {b.totals.deliveryKm && b.totals.deliveryEstimate
                          ? `geschat ${formatEuro(b.totals.deliveryEstimate)} (${formatNumber(b.totals.deliveryKm)} km enkele reis vanaf de bakkerij)`
                          : "de afstand is niet uitgerekend"}
                        <br />
                        <span className="text-xs text-muted">De kilometers zitten niet in het bedrag. Noem ze in je bevestiging en zet ze zelf op de factuur.</span>
                      </>
                    ) : (
                      `${areaName(b.area)}: ${formatEuro(b.totals.delivery)}`
                    )
                  ]
                ]
              : [
                  ["Dag", longDay(b.date)],
                  ["Afgestemd", b.pickupAgreed ? "✓ Volgens de klant wel" : "Nee"]
                ]
          }
        />
      </Block>
      )}

      <Block title="Contact en factuur">
        <Rows
          rows={[
            ["Contactpersoon", b.contact],
            [
              "Telefoon",
              <a className="inline-flex items-center gap-1.5 underline decoration-lijn-2 underline-offset-4" href={`tel:${b.phone.replace(/\s/g, "")}`}>
                <Icon name="phone" className="h-3.5 w-3.5" />
                {b.phone}
              </a>
            ],
            [
              "E-mail",
              <a className="inline-flex items-center gap-1.5 underline decoration-lijn-2 underline-offset-4" href={`mailto:${b.email}`}>
                <Icon name="mail" className="h-3.5 w-3.5" />
                {b.email}
              </a>
            ],
            ["Factuur naar", b.invoiceEmail !== b.email ? b.invoiceEmail : "Zelfde e-mailadres"],
            ["Factuuradres", b.invoiceAddress],
            ["Referentie", b.reference]
          ]}
        />
      </Block>

      {b.remark ? <Note>{b.remark}</Note> : null}

      {b.certificate || b.linkedin ? <ImpactBlock order={b} /> : null}

      <Block title="Bedragen">
        <dl className="grid gap-1.5 text-sm">
          {(
            [
              [`${formatNumber(t.oliebollen)} × ${formatEuro(t.oliebollen ? t.bollen / t.oliebollen : 0)}`, t.bollen],
              ["Bezorgkosten", t.delivery],
              ["Toeslag bezorgmoment", t.surcharge],
              ["Feest op locatie", t.party ?? 0],
              ["Subtotaal excl. btw", t.subtotal],
              [vatLabel, t.vat]
            ] as Array<[string, number]>
          )
            .filter(([label, v]) => v || label.startsWith("Subtotaal") || label.startsWith("Btw"))
            .map(([label, v]) => (
              <div key={label} className="flex justify-between gap-3 text-oliebol">
                <dt>{label}</dt>
                <dd className="tabular-nums">{formatEuro(v)}</dd>
              </div>
            ))}
          <div className="flex items-baseline justify-between gap-3 font-bold text-krent">
            <dt>Totaal incl. btw</dt>
            <dd className="font-serif text-xl tabular-nums">{formatEuro(t.total)}</dd>
          </div>
          {t.donation ? (
            <>
              <div className="flex justify-between gap-3 text-oliebol">
                <dt>Bijdrage aan de Partypot</dt>
                <dd className="tabular-nums">{formatEuro(t.donation)}</dd>
              </div>
              <div className="flex justify-between gap-3 font-bold text-krent">
                <dt>Op de factuur</dt>
                <dd className="tabular-nums">{formatEuro(t.invoice)}</dd>
              </div>
            </>
          ) : null}
        </dl>
      </Block>

      {b.status === "afgewezen" && b.reason ? (
        <Block title="Reden afwijzing">
          <p className="text-sm text-krent">{b.reason}</p>
          <a className={`${secondaryButton} justify-self-start`} href={declineMail}>
            <Icon name="mail" />
            Mail de klant
          </a>
        </Block>
      ) : null}

      {b.status !== "nieuw" && b.handledBy ? (
        <p className="text-xs text-muted">
          {b.status === "bevestigd" ? "Bevestigd" : "Afgewezen"} door {b.handledBy} op {b.handledAt.slice(0, 16)}.
        </p>
      ) : null}

      <div className="grid gap-3 border-t border-lijn pt-4">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {b.status === "nieuw" && !asking ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryButton} onClick={() => setAsking("bevestigen")}>
              <Icon name="check" />
              Bevestigen
            </button>
            <button type="button" className={secondaryButton} onClick={() => setAsking("afwijzen")}>
              Afwijzen
            </button>
          </div>
        ) : null}
        {asking === "bevestigen" ? (
          <ConfirmPanel confirmLabel="Bevestigen" busy={busy} onConfirm={() => void setStatus("bevestigd")} onCancel={() => setAsking(null)}>
            <p>
              De aanvraag komt als order in Bestellingen, Inpakken en Routes op <b>{longDay(b.date).toLowerCase()}</b>. Daarna verstuur je hier meteen de bevestiging naar de
              klant.
            </p>
          </ConfirmPanel>
        ) : null}
        {asking === "afwijzen" ? (
          <ConfirmPanel confirmLabel="Afwijzen" danger busy={busy} disabled={!reason.trim()} onConfirm={() => void setStatus("afgewezen", reason)} onCancel={() => setAsking(null)}>
            <label htmlFor="reden" className={fieldLabel}>
              Waarom?
            </label>
            <textarea id="reden" rows={2} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Bijvoorbeeld: op die dag zitten we vol." />
            <p className="text-xs text-muted">Daarna kun je de klant mailen met deze reden erin.</p>
          </ConfirmPanel>
        ) : null}
        {b.status === "bevestigd" && b.totals.oliebollen > 0 ? <CustomerMail order={b} meta={meta} session={session} run={run} waiting={busy} fresh={justConfirmed} /> : null}
        {b.status !== "nieuw" ? (
          <button type="button" className={`${textAction} justify-self-start`} disabled={busy} onClick={() => void setStatus("nieuw")}>
            Terugzetten naar nieuw
          </button>
        ) : null}
      </div>
    </Drawer>
  );
}

/** Certificaat en LinkedIn-tekst, volgens de telregel: oliebollen ÷ 10, Bandpartner zijn gasten. */
function ImpactBlock({ order: b }: { order: BusinessOrder }) {
  const { ouderen, band } = impactOf(b);
  const post = linkedinText(b);
  const [blocked, setBlocked] = useState(false);
  return (
    <Block title="Certificaat en LinkedIn">
      <p className="text-sm text-oliebol">
        {band ? `Een eigen middag voor ${formatNumber(ouderen)} gasten.` : `${formatNumber(ouderen)} ${ouderen === 1 ? "oudje" : "oudjes"} op de dansvloer.`}
      </p>
      {b.certificate ? (
        <button type="button" className={`${secondaryButton} justify-self-start`} onClick={() => setBlocked(!openCertificate(b))}>
          Impactcertificaat openen
        </button>
      ) : null}
      {blocked ? <Notice tone="warning">Je browser hield het nieuwe tabblad tegen. Sta pop-ups toe voor het platform en probeer het opnieuw.</Notice> : null}
      {b.linkedin ? (
        <div className="grid gap-2">
          <textarea readOnly rows={8} className={`${inputClass} text-sm`} value={post} aria-label="LinkedIn-tekst" />
          <CopyButton text={post} label="Kopieer LinkedIn-tekst" />
        </div>
      ) : null}
    </Block>
  );
}
