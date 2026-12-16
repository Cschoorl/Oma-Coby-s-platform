import { useState } from "react";
import { backend, DEMO_CODES, type Session } from "../../data/backend";
import { Card, Notice, fieldLabel, inputClass, primaryButton, secondaryButton, textAction, toast } from "../../components/ui";
import { tidyCode } from "../../lib/loginText";
import { appLink } from "../../lib/router";

const UNKNOWN_CODE = "Onbekende toegangscode.";

/**
 * Logs in with the code as typed; when that is unknown, once more without what a phone keyboard may have
 * added (a space, a long dash), for a script that still compares exactly. Returns the code that worked.
 */
async function loginWith(typed: string) {
  try {
    return { role: await backend.login(typed), code: typed };
  } catch (err) {
    const tidy = tidyCode(typed);
    if (!(err instanceof Error) || err.message !== UNKNOWN_CODE || tidy === typed) throw err;
    return { role: await backend.login(tidy), code: tidy };
  }
}

export function LoginPage({ onLogin }: { onLogin: (session: Session) => void }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Vul je naam in, zodat zichtbaar is wie wat heeft gedaan.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { role, code: used } = await loginWith(code.trim());
      // A helper is not on any list of the organisation: the full name is how beheer knows whose declaration it is.
      if (role === "helper" && name.trim().split(/\s+/).length < 2) {
        setError("Vul je voor- en achternaam in, zodat we weten van wie de declaratie is.");
        return;
      }
      onLogin({ code: used, role, name: name.trim() });
      toast(`Welkom, ${name.trim().split(" ")[0]}!`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Inloggen mislukt.";
      if (message === UNKNOWN_CODE) {
        // Typed blind, a wrong character is invisible (Michael, 16 december): show the code instead of only refusing it.
        setShown(true);
        setError("Deze code kennen we niet. Je ziet nu wat je hebt getypt: vergelijk het met de code in je bericht.");
      } else setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto grid w-full max-w-md gap-4 pt-2">
      <h1 className="text-center font-display text-[38px] uppercase leading-none tracking-wide text-krent">
        Wie helpt <span className="text-feest">Oma Coby</span> vandaag?
      </h1>
      <Card>
        <div className="grid gap-3">
          <label className="grid gap-1 text-sm">
            <span className={fieldLabel}>Je naam</span>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Voor- en achternaam" />
          </label>
          <label className="grid gap-1 text-sm">
            <span className={fieldLabel}>Toegangscode</span>
            <span className="flex gap-2">
              <input
                className={inputClass}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                type={shown ? "text" : "password"}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
              <button type="button" className={`${secondaryButton} shrink-0`} aria-pressed={shown} onClick={() => setShown((on) => !on)}>
                {shown ? "Verberg" : "Toon"}
              </button>
            </span>
            <span className="text-xs text-muted">De code van je rol krijg je van de organisatie.</span>
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Controleren…" : "Inloggen"}
          </button>
        </div>
      </Card>
      {backend.kind === "demo" ? (
        <Notice tone="info">
          Demo-codes: beheer <code>{DEMO_CODES.beheer}</code>, inpakker <code>{DEMO_CODES.inpakker}</code>, bezorger <code>{DEMO_CODES.bezorger}</code>, helper <code>{DEMO_CODES.helper}</code>.
        </Notice>
      ) : null}
      <p className="text-center text-sm text-krent">
        Wil je meehelpen?{" "}
        <a className={textAction} href={appLink("/aanmelden")}>
          Meld je aan als vrijwilliger
        </a>
      </p>
    </form>
  );
}
