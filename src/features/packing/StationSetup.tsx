import { useState } from "react";
import { Icon, Segmented, cardClass, primaryButton, secondaryButton, toast } from "../../components/ui";
import { appLink } from "../../lib/router";

/*
 * Setting up a laptop as printstation, once. The laptop gets a start file (Windows) or a start icon
 * (Mac) that opens the printstation in its own Chrome window with --kiosk-printing: it prints straight
 * to the default printer, without a print dialog, next to any Chrome that is already open. The same
 * file makes the DYMO the default printer. The window opens on ?station=1, so the page knows it was
 * started the right way.
 */

type System = "windows" | "mac";

const PROFILE = "OmaCoby-Printstation";
/**
 * Chrome must not treat the station as a page in the background: not when the window is covered by another
 * window, and not by slowing down its timers. Otherwise it stops listening and the phones see "uit".
 */
const KEEP_RUNNING = "--disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling";

function stationUrl(): string {
  return appLink("/printstation?station=1");
}

/** The start file for Windows: Chrome (or Edge, which every Windows has) with its own profile and silent printing. */
export function windowsStarter(url: string): string {
  return [
    "@echo off",
    "title Printstation Oma Coby",
    `set "URL=${url}"`,
    `set "PROFIEL=%LOCALAPPDATA%\\${PROFILE}"`,
    'set "B="',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "B=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined B if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "B=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined B if exist "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" set "B=%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined B if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "B=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined B if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "B=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    "if not defined B (",
    "  echo Geen Chrome of Edge gevonden. Installeer Google Chrome en start dit bestand opnieuw.",
    "  pause",
    "  exit /b 1",
    ")",
    "rem De DYMO wordt de standaardprinter, en Windows wisselt die niet meer zelf.",
    'reg add "HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Windows" /v LegacyDefaultPrinterMode /t REG_DWORD /d 1 /f >nul 2>&1',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Get-Printer | Where-Object { $_.Name -like '*DYMO*' } | Select-Object -First 1; if ($p) { (New-Object -ComObject WScript.Network).SetDefaultPrinter($p.Name); Write-Host ('Standaardprinter: ' + $p.Name) } else { Write-Host 'Let op: geen DYMO gevonden. Sluit hem aan en start dit bestand opnieuw.'; Start-Sleep -Seconds 8 }"`,
    `start "" "%B%" --user-data-dir="%PROFIEL%" --kiosk-printing --no-first-run ${KEEP_RUNNING} --app="%URL%"`,
    ""
  ].join("\r\n");
}

/**
 * One line for Terminal on a Mac: the DYMO as default printer with paper 99014, and the app "Printstation Oma Coby"
 * on the desktop. That app opens the printstation in a Chrome of its own (own profile, printing without a dialog),
 * whatever browser is the default, and keeps the Mac awake with caffeinate for as long as that window is open
 * (Marks MacBook slept after 105 minutes, 14 december). Closing the window lets the Mac sleep as usual again.
 */
export function macStarter(url: string): string {
  const open = `open -na \\"Google Chrome\\" --args --user-data-dir=\\"$HOME/Library/Application Support/${PROFILE}\\" --kiosk-printing --no-first-run ${KEEP_RUNNING} --app=\\"${url}\\"`;
  const awake = `sleep 5; P=$(pgrep -f \\"[M]acOS/Google Chrome --user-data-dir=.*${PROFILE}\\" | head -n 1); if [ -n \\"$P\\" ]; then caffeinate -dis -w $P > /dev/null 2>&1 & fi`;
  return [
    `P=$(lpstat -p 2>/dev/null | awk '/DYMO/{print $2; exit}')`,
    `if [ -n "$P" ]; then lpoptions -d "$P" >/dev/null; lpoptions -p "$P" -o media=w154h286.2 >/dev/null; echo "Standaardprinter: $P"; else echo "Let op: geen DYMO gevonden. Sluit hem aan en plak deze regel opnieuw."; fi`,
    `rm -rf "$HOME/Desktop/Printstation Oma Coby.app"`,
    `osacompile -o "$HOME/Desktop/Printstation Oma Coby.app" -e 'do shell script "${open}; ${awake}"' && echo "Klaar: dubbelklik Printstation Oma Coby op je bureaublad."`
  ].join("; ");
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const guess = (): System => (/Mac/i.test(navigator.platform || navigator.userAgent) ? "mac" : "windows");

/** Step by step, for whoever sets up the laptop with the DYMO. `compact`: shown under a station that is already on. */
export function StationSetup({ onSwitchOn, compact = false }: { onSwitchOn: () => void; compact?: boolean }) {
  const [system, setSystem] = useState<System>(guess);
  const url = stationUrl();

  const steps: Record<System, React.ReactNode[]> = {
    windows: [
      <>Sluit de DYMO met USB aan en zet hem aan. Kent de laptop hem nog niet, installeer dan eerst DYMO Connect van dymo.com.</>,
      <>
        Zet het papier op <b>99014</b>: Instellingen › Printers › DYMO LabelWriter 450 › Voorkeursinstellingen › Papierformaat.
      </>,
      <>
        <button type="button" className={primaryButton} onClick={() => download("Printstation Oma Coby.bat", windowsStarter(url))}>
          <Icon name="print" />
          Download het startbestand
        </button>
        <span className="mt-1 block">Zet het op het bureaublad en dubbelklik erop. Waarschuwt Windows? Kies Meer info › Toch uitvoeren.</span>
      </>,
      <>Er opent een eigen venster. Log daar in als inpakker en druk op Testlabel.</>,
      <>Laat de laptop aan de stroom en de klep open. Na een herstart: dubbelklik weer op het startbestand.</>
    ],
    mac: [
      <>Sluit de DYMO met USB aan en zet hem aan. Kent de Mac hem nog niet, installeer dan eerst DYMO Connect van dymo.com.</>,
      <>
        Open Terminal (Cmd + spatie, typ Terminal), plak deze regel en druk op Enter:
        <span className="mt-2 flex flex-wrap items-center gap-2">
          <code className="block max-h-20 min-w-0 flex-1 overflow-auto break-all rounded-md bg-vul px-2 py-1.5 text-[11px] text-krent">{macStarter(url)}</code>
          <button
            type="button"
            className={secondaryButton}
            onClick={() =>
              void navigator.clipboard.writeText(macStarter(url)).then(
                () => toast("Gekopieerd. Plak het in Terminal."),
                () => toast("Kopiëren lukte niet: selecteer de regel en kopieer hem zelf.")
              )
            }
          >
            Kopieer
          </button>
        </span>
      </>,
      <>Dubbelklik op het bureaublad op Printstation Oma Coby, ook als Chrome je gewone browser is: het opent een eigen venster dat zonder printvenster print en de Mac wakker houdt. Log in als inpakker en druk op Testlabel.</>,
      <>Laat de laptop aan de stroom en de klep open, en open het printstation nooit via een bladwijzer in je gewone Chrome. Na een herstart: dubbelklik weer op Printstation Oma Coby.</>
    ]
  };

  return (
    <section className={`${cardClass} grid gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-serif text-xl font-bold text-krent">Zet deze laptop klaar</p>
        <Segmented
          label="Soort laptop"
          value={system}
          onChange={setSystem}
          options={[
            ["windows", "Windows"],
            ["mac", "Mac"]
          ]}
        />
      </div>
      <ol className="grid gap-3">
        {steps[system].map((step, i) => (
          <li key={i} className="flex gap-3 text-sm text-krent">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gouwe-100 text-xs font-bold text-gouwe-ink">{i + 1}</span>
            <span className="min-w-0 flex-1 pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      {compact ? null : (
        <div className="grid gap-1 border-t border-lijn pt-3">
          <button type="button" className={`${secondaryButton} justify-self-start`} onClick={onSwitchOn}>
            Zet dit apparaat aan als printstation
          </button>
          <p className="text-xs text-muted">Zonder startbestand opent bij elk label het printvenster van de browser; kies daar de DYMO. Met het startbestand gaat dat vanzelf.</p>
        </div>
      )}
    </section>
  );
}
