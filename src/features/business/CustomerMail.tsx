import { useEffect, useRef, useState } from "react";
import { backend, type Session } from "../../data/backend";
import type { BusinessOrder } from "../../types/business";
import { isConfirmed, type OrderMeta } from "../../types/dashboard";
import { Badge, ConfirmPanel, Icon, Notice, Segmented, fieldLabel, ghostButton, inputClass, primaryButton, toast } from "../../components/ui";
import { BUSINESS_DEFAULTS } from "../../config";
import { formatChangeTime } from "../../lib/orderChanges";
import { effectiveNote } from "../../utils/orderUtils";
import { MANUAL_WAYS, confirmationSubject, defaultConfirmation } from "../../utils/confirmation";
import { businessToOrder } from "./business";

type Run = (change: () => Promise<unknown>) => Promise<void>;

/** A confirmed request with oliebollen is an order in Bestellingen; only that one gets a customer confirmation. */
export function needsCustomerMail(b: BusinessOrder, meta: OrderMeta): boolean {
  return b.status === "bevestigd" && b.totals.oliebollen > 0 && !isConfirmed(meta);
}

/**
 * The confirmation to the customer, right where beheer confirms the request (Misha, 16 december: after
 * Bevestigen she expected the mail on the next screen). Same mail and same bookkeeping as on Bestellingen.
 */
export function CustomerMail({ order: b, meta, session, run, waiting, fresh }: { order: BusinessOrder; meta: OrderMeta; session: Session; run: Run; waiting: boolean; fresh: boolean }) {
  const order = businessToOrder(b, BUSINESS_DEFAULTS);
  const standard = defaultConfirmation(order, effectiveNote(order, meta), b);
  const [text, setText] = useState(meta.confirmationText || standard);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"send" | "manual" | null>(null);
  const [askManual, setAskManual] = useState(false);
  const [askSend, setAskSend] = useState(false);
  const [how, setHow] = useState(MANUAL_WAYS[0]);
  const [error, setError] = useState("");
  const block = useRef<HTMLDivElement>(null);

  // Until beheer types, the text follows the request (another day, another amount).
  useEffect(() => {
    if (!dirty) setText(meta.confirmationText || standard);
  }, [meta.confirmationText, standard, dirty]);

  // Just confirmed: bring the next step into view.
  useEffect(() => {
    if (fresh) block.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [fresh]);

  async function act(key: "send" | "manual", change: () => Promise<unknown>, done: string) {
    setBusy(key);
    setError("");
    try {
      await run(change);
      setDirty(false);
      toast(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Er ging iets mis.");
    } finally {
      setBusy(null);
    }
  }

  const sent = meta.confirmationStatus === "verzonden";
  const manual = meta.confirmationStatus === "handmatig";
  const failed = !sent && !manual && Boolean(meta.confirmationError);

  return (
    <div ref={block} className="grid scroll-mt-4 gap-3 rounded-kaart bg-papier p-3.5 shadow-zwevend">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={fieldLabel}>Bevestiging naar de klant</h3>
        {sent || manual ? <Badge tone="klaar">✓ Bevestigd{manual ? " zonder mail" : ""}</Badge> : failed ? <Badge tone="probleem">! Mail mislukt</Badge> : <Badge tone="aandacht">~ Nog versturen</Badge>}
      </div>

      {sent ? (
        <p className="text-sm text-kerst-ink">
          Verstuurd op {formatChangeTime(meta.confirmationSentAt)}
          {meta.confirmationSentTo ? ` naar ${meta.confirmationSentTo}` : ""}.
        </p>
      ) : manual ? (
        <p className="text-sm text-kerst-ink">
          Bevestigd zonder mail{meta.confirmationSentTo ? `, ${meta.confirmationSentTo}` : ""}, op {formatChangeTime(meta.confirmationSentAt)}
          {meta.updatedBy ? ` door ${meta.updatedBy}` : ""}.
        </p>
      ) : (
        <>
          {failed ? (
            <Notice tone="error">
              Versturen is mislukt{meta.confirmationAttemptAt ? ` (${formatChangeTime(meta.confirmationAttemptAt)})` : ""}: {meta.confirmationError}. Controleer het e-mailadres en probeer het opnieuw.
            </Notice>
          ) : (
            <p className="text-sm text-krent">De klant heeft nog geen bevestiging. Kijk de tekst na en verstuur hem hier.</p>
          )}
          <p className="text-xs text-muted">Onderwerp: {confirmationSubject(order)}</p>
          <textarea
            aria-label="Tekst van de bevestiging"
            className={`${inputClass} min-h-[260px] text-[13px] leading-relaxed`}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setDirty(true);
            }}
          />
          {/* A failed mail is saved with the order and shown above; this is for anything else (no connection). */}
          {error && !failed ? <Notice tone="error">{error}</Notice> : null}
          {!b.email ? <Notice tone="warning">Deze aanvraag heeft geen e-mailadres. Zet hem op bevestigd als je het zelf met de klant hebt afgesproken.</Notice> : null}
          {askManual ? (
            <ConfirmPanel confirmLabel="Ja, zet op bevestigd" busy={busy === "manual"} onConfirm={() => void act("manual", () => backend.markConfirmed(session, b.id, how, true), "Bevestigd. Hij staat nu bij Bevestigd.").then(() => setAskManual(false))} onCancel={() => setAskManual(false)}>
              <p>De klant krijgt geen mail van het platform. Hoe heb je het bevestigd?</p>
              <Segmented label="Hoe bevestigd" value={how} onChange={setHow} options={MANUAL_WAYS.map((w) => [w, w.charAt(0).toUpperCase() + w.slice(1)] as [string, string])} />
            </ConfirmPanel>
          ) : askSend ? (
            <ConfirmPanel
              confirmLabel="Ja, versturen"
              busy={busy === "send"}
              onConfirm={() => void act("send", () => backend.sendConfirmation(session, b.id, confirmationSubject(order), text), `Bevestiging verstuurd naar ${b.email}.`).then(() => setAskSend(false))}
              onCancel={() => setAskSend(false)}
            >
              <p>
                Bevestiging versturen naar <b>{b.email}</b>?
              </p>
            </ConfirmPanel>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" className={primaryButton} disabled={busy !== null || waiting || !b.email || !text.trim()} onClick={() => setAskSend(true)}>
                <Icon name="mail" />
                {busy === "send" ? "Versturen…" : waiting ? "Even wachten…" : failed ? "Opnieuw versturen" : "Verstuur bevestiging"}
              </button>
              <button type="button" className={ghostButton} disabled={busy !== null || waiting} onClick={() => setAskManual(true)}>
                Al afgesproken, geen mail
              </button>
            </div>
          )}
          {b.email && !askSend && !askManual ? <p className="text-xs text-muted">Versturen kan ook later, hier of vanuit Bestellingen.</p> : null}
        </>
      )}
    </div>
  );
}
