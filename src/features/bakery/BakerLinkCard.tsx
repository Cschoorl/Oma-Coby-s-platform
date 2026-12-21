import { useState } from "react";
import { backend, type Session } from "../../data/backend";
import { Card, ConfirmPanel, CopyButton, Icon, Notice, SectionTitle, ghostButton, inputClass, primaryButton, secondaryButton, toast } from "../../components/ui";
import { appLink } from "../../lib/router";
import { whatsappLink } from "../../lib/bakeShare";
import { bakerPath } from "../../lib/bakerView";

/**
 * Beheer › Bakkerij: de link naar het bakkersoverzicht (#/bakker). De bakker kijkt daar zelf, zonder inloggen;
 * doorgeven hierboven blijft het moment waarop het aantal vastligt.
 */
export function BakerLinkCard({ session, bakeryPhone }: { session: Session; bakeryPhone: string }) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(renew: boolean) {
    setBusy(true);
    setError(null);
    try {
      const key = await backend.bakerLink(session, renew);
      setLink(appLink(bakerPath(key)));
      if (renew) toast("Nieuwe link gemaakt. De oude werkt niet meer.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "De link kon niet worden gemaakt.");
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  const message = `Hoi! Hier zie je altijd hoeveel oliebollen er per dag gebakken moeten worden, hoeveel dozen, wat er vroeg weg moet en wat er misschien nog bij komt. Het ververst vanzelf:\n${link}`;

  return (
    <Card>
      <SectionTitle
        title="Overzicht voor de bakker"
        subtitle="Een link zonder inloggen. De bakker ziet per leverdag de aantallen, de dozen, wat vroeg weg moet en wat nog niet zeker is. Geen namen, adressen of bedragen. Wat je hierboven doorgeeft, ziet hij als vastgezet."
      />
      {!link ? (
        <button type="button" className={`${primaryButton} min-h-[44px]`} disabled={busy} onClick={() => void load(false)}>
          {busy ? "Bezig…" : "Toon de link"}
        </button>
      ) : (
        <div className="grid gap-3">
          <input className={inputClass} readOnly value={link} aria-label="Link voor de bakker" onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${primaryButton} min-h-[44px]`} onClick={() => window.open(whatsappLink(message, bakeryPhone), "_blank", "noopener")}>
              <Icon name="whatsapp" />
              Stuur via WhatsApp
            </button>
            <CopyButton text={link} label="Kopieer link" done="Link gekopieerd" className={`${secondaryButton} min-h-[44px]`} />
            <a className={`${ghostButton} min-h-[44px]`} href={link} target="_blank" rel="noopener">
              Bekijk zoals de bakker
            </a>
          </div>
          {asking ? (
            <ConfirmPanel confirmLabel="Ja, nieuwe link" danger busy={busy} onConfirm={() => void load(true)} onCancel={() => setAsking(false)}>
              <p>Een nieuwe link maken? De oude link werkt dan niet meer; stuur de bakker de nieuwe.</p>
            </ConfirmPanel>
          ) : (
            <button type="button" className={`${ghostButton} justify-self-start text-xs`} onClick={() => setAsking(true)}>
              Nieuwe link maken (de oude werkt dan niet meer)
            </button>
          )}
        </div>
      )}
      {error ? <div className="mt-3"><Notice tone="error">{error}</Notice></div> : null}
    </Card>
  );
}
