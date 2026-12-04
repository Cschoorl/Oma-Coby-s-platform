import { Segmented, fieldLabel } from "../../components/ui";
import { MANUAL_WAYS } from "../../utils/confirmation";

/** `now`: the customer already knows, so the new order goes straight to Bevestigd; `how` says how it was agreed. */
export interface ConfirmNow {
  now: boolean;
  how: string;
}

/** For a new order: confirm later with the mail from the platform, or straight away because it was already agreed. */
export function ConfirmChoice({ value, onChange }: { value: ConfirmNow; onChange: (v: ConfirmNow) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className={fieldLabel}>Klantbevestiging</legend>
      <Segmented
        label="Klantbevestiging"
        value={value.now ? "nu" : "later"}
        onChange={(v) => onChange({ now: v === "nu", how: value.how || MANUAL_WAYS[0] })}
        options={[
          ["later", "Straks per mail bevestigen"],
          ["nu", "Al afgesproken: meteen bevestigd"]
        ]}
      />
      {value.now ? (
        <div className="grid gap-1 text-sm">
          <span className="text-muted">Hoe heb je het bevestigd?</span>
          <Segmented label="Hoe bevestigd" value={value.how || MANUAL_WAYS[0]} onChange={(how) => onChange({ ...value, how })} options={MANUAL_WAYS.map((w) => [w, w.charAt(0).toUpperCase() + w.slice(1)] as [string, string])} />
        </div>
      ) : (
        <p className="text-xs text-muted">Hij komt bij Nog bevestigen. Daar verstuur je de bevestigingsmail.</p>
      )}
    </fieldset>
  );
}
