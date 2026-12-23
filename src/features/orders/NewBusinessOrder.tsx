import { useEffect, useMemo, useState, type ReactNode } from "react";
import { backend, type Session } from "../../data/backend";
import type { DashboardState } from "../../types/dashboard";
import type { BusinessInfo, BusinessOccasion, BusinessOrderInput, BusinessSource } from "../../types/business";
import { Notice, Segmented, fieldLabel, formatEuro, ghostButton, inputClass, primaryButton, toast } from "../../components/ui";
import { BUSINESS_DEFAULTS } from "../../config";
import { AddressSearch } from "../business/AddressSearch";
import { areaName, businessTotals, chosenPackage, cleanBusinessInput, donationOnly, emptyBusinessInput, momentLabel, packageRank, sourceLabel, validateBusinessBeheer } from "../business/business";
import { OrderFilters } from "./OrderFilters";
import { ConfirmChoice, type ConfirmNow } from "./ConfirmChoice";

type Run = (change: () => Promise<unknown>) => Promise<void>;

const OCCASIONS: Array<[Exclude<BusinessOccasion, "">, string]> = [
  ["borrel", "Trakteren"],
  ["event", "Evenement"],
  ["relatiegeschenk", "Relatiegeschenk"]
];

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-start gap-2 text-sm text-krent">
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-krent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/**
 * Beheer voert zelf een zakelijke bestelling in, met alles wat het bestelformulier vraagt: pakket, waarvoor, bezorgmoment,
 * factuurgegevens, referentie, Partypot en de extra's. Hij komt bij Zakelijk als bevestigd en staat dan in Bestellingen.
 * Geen besteltermijn, minimum of sluiting: dat is voor klanten die zelf bestellen.
 */
export function NewBusinessOrder({ state, session, run, typeField, onDone }: { state: DashboardState; session: Session; run: Run; typeField: ReactNode; onDone: (id: string | null) => void }) {
  const [info, setInfo] = useState<BusinessInfo>(BUSINESS_DEFAULTS);
  useEffect(() => {
    let live = true;
    backend
      .getBusinessInfo()
      .then((i) => live && setInfo(i))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const dates = useMemo(
    () => Array.from(new Set([...info.deliveryDays, ...state.orders.map((o) => o.deliveryDate), ...state.agenda.map((a) => a.date)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort(),
    [info.deliveryDays, state.orders, state.agenda]
  );
  const [input, setInput] = useState<BusinessOrderInput>(() => ({ ...emptyBusinessInput(), date: dates[0] ?? "" }));
  const [confirm, setConfirm] = useState<ConfirmNow>({ now: false, how: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof BusinessOrderInput>(key: K) => (value: BusinessOrderInput[K]) => setInput((i) => ({ ...i, [key]: value }));
  const count = (v: string) => Number(v.replace(/\D/g, "")) || 0;

  const clean = cleanBusinessInput(input, info);
  const totals = businessTotals(clean, info);
  const pkg = chosenPackage(clean, info);
  const rank = packageRank(pkg);
  const only = donationOnly(input);
  const total = input.withRaisins + input.withoutRaisins;
  const partyPossible = total >= info.party.oliebollen;

  async function save() {
    const problem = validateBusinessBeheer(input);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let id: string | null = null;
      await run(async () => {
        id = (await backend.createBusinessOrder(session, input)).id;
        if (confirm.now && id) await backend.markConfirmed(session, id, confirm.how, true);
      });
      toast(confirm.now ? `Zakelijke bestelling ${id} aangemaakt en bevestigd.` : `Zakelijke bestelling ${id} aangemaakt.`);
      onDone(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aanmaken is mislukt.");
    } finally {
      setBusy(false);
    }
  }

  const line = (label: string, value: number, strong = false) => (
    <div className={`flex justify-between gap-3 ${strong ? "font-bold text-krent" : "text-oliebol"}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatEuro(value)}</dd>
    </div>
  );

  return (
    <div className="grid gap-5">
      <div className="grid gap-2 sm:grid-cols-[14rem_1fr]">
        {typeField}
        <label className="grid gap-1 text-sm">
          <span className={fieldLabel}>Naam onderneming</span>
          <input className={inputClass} value={input.company} onChange={(e) => set("company")(e.target.value)} />
        </label>
      </div>

      <fieldset className="grid gap-2">
        <legend className={fieldLabel}>Oliebollen</legend>
        <div className="grid grid-cols-3 gap-2">
          <label className="grid gap-1 text-sm">
            <span className="text-muted">MET krenten</span>
            <input className={inputClass} inputMode="numeric" value={input.withRaisins || ""} onChange={(e) => set("withRaisins")(count(e.target.value))} />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted">ZONDER krenten</span>
            <input className={inputClass} inputMode="numeric" value={input.withoutRaisins || ""} onChange={(e) => set("withoutRaisins")(count(e.target.value))} />
          </label>
          <div className="grid gap-1 text-sm">
            <span className="text-muted">TOTAAL</span>
            <p className="flex min-h-[40px] items-center font-serif text-xl font-bold tabular-nums text-krent">{total}</p>
          </div>
        </div>
        <p className="text-sm text-oliebol">
          {total === 0
            ? "Het pakket volgt uit het aantal."
            : pkg
              ? <>Pakket <b className="text-krent">{pkg.name}</b> · {totals.ouderen} oudjes op de dansvloer</>
              : `Geen pakket: dat begint bij ${info.packages[0]?.oliebollen ?? "?"} oliebollen.`}
        </p>
        {partyPossible ? (
          <div className="grid gap-2 sm:grid-cols-[1fr_10rem] sm:items-end">
            <Check checked={input.pakket === "feest"} onChange={(v) => setInput((i) => ({ ...i, pakket: v ? "feest" : "", guests: v ? i.guests : 0 }))}>
              Feestpartner: een feest op locatie met band
            </Check>
            {input.pakket === "feest" ? (
              <label className="grid gap-1 text-sm">
                <span className="text-muted">Aantal gasten</span>
                <input className={inputClass} inputMode="numeric" value={input.guests || ""} onChange={(e) => set("guests")(count(e.target.value))} />
              </label>
            ) : null}
          </div>
        ) : null}
        {!only && input.pakket !== "feest" ? (
          <div className="grid gap-1 text-sm">
            <span className="text-muted">Waar zijn de oliebollen voor?</span>
            <Segmented label="Waarvoor" value={input.occasion || ("" as BusinessOccasion)} onChange={set("occasion")} options={OCCASIONS} />
          </div>
        ) : null}
      </fieldset>

      {!only ? (
        <fieldset className="grid gap-2">
          <legend className={fieldLabel}>Bezorgen</legend>
          <OrderFilters label="Leverdag" selectedDate={input.date} availableDates={dates} onDateChange={set("date")} />
          <div className="grid gap-1 text-sm">
            <span className="text-muted">Bezorgmoment</span>
            <Segmented
              label="Bezorgmoment"
              value={input.moment === "voor10" ? "voor10" : "regulier"}
              onChange={set("moment")}
              options={[
                ["regulier", momentLabel.regulier],
                ["voor10", `Vóór 10:00 (+ ${formatEuro(info.surcharges.voor10)})`]
              ]}
            />
          </div>
          <AddressSearch
            id="nieuwe-zakelijke-bestelling-adres"
            value={input.street}
            onChange={set("street")}
            onPick={(a) => setInput((i) => ({ ...i, street: a.street, postalCode: a.postalCode, city: a.city }))}
            listLabel="Adressen"
            label="Bezorgadres"
            placeholder="Straat en huisnummer"
          />
          <div className="grid grid-cols-[8rem_1fr] gap-2">
            <input className={inputClass} value={input.postalCode} onChange={(e) => set("postalCode")(e.target.value)} placeholder="Postcode" aria-label="Postcode" />
            <input className={inputClass} value={input.city} onChange={(e) => set("city")(e.target.value)} placeholder="Plaats" aria-label="Plaats" />
          </div>
          {clean.area ? (
            <p className="text-sm text-oliebol">
              {areaName(clean.area)} ·{" "}
              {input.noDeliveryFee ? (
                "gratis bezorgen"
              ) : (
                <>
                  bezorgen {formatEuro(info.fees[clean.area])} excl. btw
                  {totals.deliveryLater ? `, plus ${formatEuro(info.perKm)} per km vanaf de bakkerij (rekent het script uit)` : ""}
                </>
              )}
            </p>
          ) : null}
          <Check checked={!!input.noDeliveryFee} onChange={set("noDeliveryFee")}>
            Bezorgkosten uit: geen zonetarief en geen kilometers
          </Check>
          {input.moment === "voor10" ? (
            <Check checked={!!input.noSurcharge} onChange={set("noSurcharge")}>
              Toeslag vóór 10:00 uit: wel vóór 10:00 bezorgen, zonder toeslag
            </Check>
          ) : null}
        </fieldset>
      ) : null}

      <fieldset className="grid gap-2">
        <legend className={fieldLabel}>Contact</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          <input className={inputClass} value={input.contact} onChange={(e) => set("contact")(e.target.value)} placeholder="Contactpersoon" aria-label="Contactpersoon" />
          <input className={inputClass} type="tel" value={input.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="Telefoon" aria-label="Telefoon" />
          <input className={inputClass} type="email" value={input.email} onChange={(e) => set("email")(e.target.value)} placeholder="E-mail" aria-label="E-mail" />
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className={fieldLabel}>Factuur</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span className="text-muted">E-mailadres voor de factuur</span>
            <input className={inputClass} type="email" value={input.invoiceEmail} onChange={(e) => set("invoiceEmail")(e.target.value)} placeholder="facturen@bedrijf.nl" />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted">Referentie of grootboeknummer</span>
            <input className={inputClass} value={input.reference} onChange={(e) => set("reference")(e.target.value)} />
          </label>
        </div>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Factuuradres (als het anders is dan het bezorgadres)</span>
          <textarea className={`${inputClass} min-h-[64px]`} value={input.invoiceAddress} onChange={(e) => set("invoiceAddress")(e.target.value)} />
        </label>
        <label className="grid max-w-[14rem] gap-1 text-sm">
          <span className="text-muted">Bijdrage aan de Partypot (€)</span>
          <input className={inputClass} inputMode="numeric" value={input.donation || ""} onChange={(e) => set("donation")(count(e.target.value))} />
        </label>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className={fieldLabel}>Extra's</legend>
        {rank >= 1 ? (
          <>
            <Check checked={input.wallOfFame} onChange={set("wallOfFame")}>
              Op de wall of fame: naam{rank >= 2 ? " en logo" : ""} en het aantal oudjes, nooit bedragen
            </Check>
            <Check checked={input.certificate} onChange={set("certificate")}>
              Impactcertificaat
            </Check>
            {input.certificate ? (
              <input className={inputClass} value={input.certificateName} onChange={(e) => set("certificateName")(e.target.value)} placeholder={`Naam op het certificaat (leeg: ${input.company || "naam onderneming"})`} aria-label="Naam op het certificaat" />
            ) : null}
            {rank >= 2 ? (
              <Check checked={input.linkedin} onChange={set("linkedin")}>
                LinkedIn-badge met een kant-en-klare post
              </Check>
            ) : null}
          </>
        ) : !only ? (
          <p className="text-sm text-muted">Wall of fame, certificaat en LinkedIn-badge horen bij een pakket.</p>
        ) : null}
        {!only ? (
          <>
            <Check checked={input.remindNextYear} onChange={set("remindNextYear")}>
              Herinner ons volgend jaar
            </Check>
            <Check checked={input.multiYear} onChange={set("multiYear")}>
              Vaste partner voor meerdere jaren: we nemen contact op
            </Check>
          </>
        ) : null}
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span className="text-muted">Hoe kwamen ze bij ons?</span>
            <select className={inputClass} value={input.source} onChange={(e) => set("source")(e.target.value as BusinessSource)}>
              <option value="">Weet ik niet</option>
              {Object.entries(sourceLabel).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {input.source === "ambassadeur" ? (
            <label className="grid gap-1 text-sm">
              <span className="text-muted">Naam van de ambassadeur</span>
              <input className={inputClass} value={input.ambassador} onChange={(e) => set("ambassador")(e.target.value)} />
            </label>
          ) : null}
        </div>
      </fieldset>

      <label className="grid gap-1 text-sm">
        <span className={fieldLabel}>Opmerking</span>
        <textarea className={`${inputClass} min-h-[64px]`} value={input.remark} onChange={(e) => set("remark")(e.target.value)} />
      </label>

      {total > 0 || input.donation > 0 ? (
        <div className="grid gap-1 text-sm">
          <span className={fieldLabel}>Bedrag</span>
          <dl className="grid max-w-sm gap-0.5">
            {totals.oliebollen ? line(`${totals.oliebollen} oliebollen`, totals.bollen) : null}
            {totals.party ? line("Feest op locatie", totals.party) : null}
            {totals.delivery ? line("Bezorgen", totals.delivery) : null}
            {totals.surcharge ? line("Toeslag vóór 10:00", totals.surcharge) : null}
            {line("Btw", totals.vat)}
            {line("Totaal incl. btw", totals.total, true)}
            {totals.donation ? line("Partypot", totals.donation) : null}
            {totals.donation ? line("Factuurbedrag", totals.invoice, true) : null}
          </dl>
          <p className="text-xs text-muted">Het script rekent bij opslaan na met de prijzen uit de Sheet.</p>
        </div>
      ) : null}

      <ConfirmChoice value={confirm} onChange={setConfirm} />

      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryButton} disabled={busy} onClick={() => void save()}>
          {busy ? "Opslaan…" : "Bestelling aanmaken"}
        </button>
        <button type="button" className={ghostButton} disabled={busy} onClick={() => onDone(null)}>
          Annuleren
        </button>
      </div>
    </div>
  );
}
