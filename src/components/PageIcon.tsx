import type { ReactNode } from "react";

/*
 * Een getekend icoon per onderdeel van het dashboard: ouderwetse spullen uit de tijd van Oma Coby, in vlakke
 * kleur zonder outlines (zoals de poppetjes). Contrast doet het werk: een lichte en een donkere tint van
 * dezelfde kleur. Alleen als versiering naast een titel; de tekst zegt altijd wat het is.
 */

const K = { krent: "#261f1f", oliebol: "#5c4238", bruin: "#b5763c", licht: "#e8b97d", feest: "#d05438", feestD: "#9a3219", kerst: "#69873c", kerstD: "#3c561b", gouwe: "#dcc05d", gouweD: "#b8963a", meel: "#f9f3d9", papier: "#fffdf6", mist: "#98afc6", mistD: "#5f7d99", lavendel: "#aea1d0", staal: "#c9cfd3", staalD: "#8e979d" };

const icons: Record<string, ReactNode> = {
  // Bestellingen: het bonnenboekje van de toonbank.
  "/orders": (
    <>
      <rect x="13" y="8" width="38" height="50" rx="4" fill={K.gouwe} />
      <rect x="17" y="14" width="30" height="40" rx="2" fill={K.papier} />
      <rect x="24" y="5" width="16" height="9" rx="3" fill={K.oliebol} />
      <circle cx="32" cy="9" r="2" fill={K.gouwe} />
      <rect x="21" y="21" width="15" height="3" rx="1.5" fill={K.oliebol} />
      <rect x="21" y="28" width="22" height="2.5" rx="1.25" fill={K.staal} />
      <rect x="21" y="34" width="22" height="2.5" rx="1.25" fill={K.staal} />
      <rect x="21" y="40" width="14" height="2.5" rx="1.25" fill={K.staal} />
      <path d="M36 45.500l3 3 6-7" fill="none" stroke={K.kerst} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // Zakelijk: de aktetas.
  "/zakelijk": (
    <>
      <path d="M24 18v-4a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v4h-4v-3.500h-8V18z" fill={K.oliebol} />
      <rect x="7" y="18" width="50" height="36" rx="5" fill={K.bruin} />
      <path d="M7 23a5 5 0 0 1 5-5h40a5 5 0 0 1 5 5v9c-8 4-16 6-25 6S15 36 7 32z" fill={K.licht} />
      <rect x="27" y="32" width="10" height="9" rx="2" fill={K.gouwe} />
      <rect x="30.5" y="35" width="3" height="4" rx="1.5" fill={K.oliebol} />
      <rect x="12" y="22" width="3" height="5" rx="1.5" fill={K.bruin} />
      <rect x="49" y="22" width="3" height="5" rx="1.5" fill={K.bruin} />
    </>
  ),
  // Wall of fame: een schilderijlijst met een medaille.
  "/muur": (
    <>
      <path d="M32 3 22 12h20z" fill={K.oliebol} />
      <rect x="8" y="12" width="48" height="44" rx="3" fill={K.gouweD} />
      <rect x="12" y="16" width="40" height="36" rx="2" fill={K.gouwe} />
      <rect x="16" y="20" width="32" height="28" fill={K.meel} />
      <path d="M26 20h5l3 9h-5zM38 20h-5l-3 9h5z" fill={K.feest} />
      <circle cx="32" cy="36" r="8" fill={K.gouwe} />
      <circle cx="32" cy="36" r="5" fill={K.gouweD} />
      <path d="m32 32.5 1.1 2.3 2.5.3-1.8 1.8.4 2.5-2.2-1.2-2.2 1.2.4-2.5-1.8-1.8 2.5-.300z" fill={K.meel} />
    </>
  ),
  // Tussenstand: de weegschaal van de kruidenier.
  "/tussenstand": (
    <>
      <rect x="10" y="50" width="44" height="7" rx="3.5" fill={K.oliebol} />
      <path d="M14 50c0-10 8-18 18-18s18 8 18 18z" fill={K.feest} />
      <circle cx="32" cy="46" r="10" fill={K.papier} />
      <path d="M32 46 37.5 39.5" stroke={K.krent} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="46" r="2" fill={K.krent} />
      <rect x="30" y="20" width="4" height="13" fill={K.staalD} />
      <path d="M12 16h40l-4 6H16z" fill={K.staal} />
      <circle cx="24" cy="12" r="5" fill={K.bruin} />
      <circle cx="34" cy="10" r="6" fill={K.bruin} />
      <circle cx="42" cy="13" r="4" fill={K.bruin} />
      <circle cx="32" cy="8" r="1.2" fill={K.papier} />
      <circle cx="36" cy="9.5" r="1" fill={K.papier} />
    </>
  ),
  // Inpakken: een doos met touw en een oliebol erin.
  "/inpakken": (
    <>
      <circle cx="26" cy="20" r="9" fill={K.bruin} />
      <circle cx="40" cy="19" r="8" fill={K.licht} />
      <circle cx="23" cy="16" r="1.3" fill={K.papier} />
      <circle cx="28" cy="14.5" r="1.1" fill={K.papier} />
      <circle cx="41" cy="14.5" r="1.1" fill={K.papier} />
      <ellipse cx="27" cy="21" rx="1.8" ry="1.3" fill={K.krent} />
      <path d="M8 26h48l-4 30H12z" fill={K.licht} />
      <path d="M8 26h48l-1.2 9H9.200z" fill={K.bruin} />
      <rect x="29.5" y="26" width="5" height="30" fill={K.feest} />
      <path d="M11 44h42l-.7 5H11.700z" fill={K.feest} />
      <path d="M32 47c-5-6-10-5-9-1s6 3 9 1zm0 0c5-6 10-5 9-1s-6 3-9 1z" fill={K.feestD} />
    </>
  ),
  // Routes: de ouderwetse bestelbus van de melkboer, vol oliebollen.
  "/routes": (
    <>
      <ellipse cx="33" cy="56.5" rx="27" ry="2.5" fill={K.oliebol} opacity=".18" />
      {/* laadbak met open zijkant: oliebollen in een krat */}
      <rect x="4" y="13" width="40" height="5" rx="2.5" fill={K.mistD} />
      <rect x="5" y="16" width="38" height="31" rx="3" fill={K.mist} />
      <rect x="9" y="21" width="30" height="15" rx="2" fill={K.mistD} />
      {/* een berg oliebollen met poedersuiker */}
      {[
        [16.5, 25.5, K.licht],
        [23.5, 24.8, K.bruin],
        [30.5, 25.5, K.licht],
        [13, 30, K.bruin],
        [20, 29.6, K.licht],
        [27, 29.6, K.bruin],
        [34, 30, K.licht]
      ].map(([x, y, fill]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="3.9" fill={fill as string} />
          <circle cx={(x as number) - 1.2} cy={(y as number) - 1.6} r=".7" fill={K.papier} />
          <circle cx={(x as number) + 0.8} cy={(y as number) - 2.1} r=".55" fill={K.papier} />
          <circle cx={(x as number) + 1.9} cy={(y as number) - 0.9} r=".5" fill={K.papier} />
        </g>
      ))}
      <rect x="9" y="31.5" width="30" height="4.5" rx="1.5" fill={K.bruin} />
      <rect x="11" y="33" width="26" height="1.4" rx=".7" fill={K.licht} />
      <rect x="5" y="39" width="38" height="3" fill={K.papier} />
      {/* cabine met ronde neus */}
      <path d="M43 20h7c3 0 5 1.8 6 4.500l2 6.500c2.5.6 4 2.3 4 4.800V47H43z" fill={K.mist} />
      <path d="M46 24h4c1.6 0 2.6.9 3.1 2.400L54.7 32H46z" fill={K.papier} />
      <rect x="43" y="39" width="19" height="3" fill={K.papier} />
      <rect x="46" y="35" width="4" height="1.6" rx=".8" fill={K.mistD} />
      <circle cx="59.5" cy="36.5" r="2" fill={K.gouwe} />
      {/* onderstel, bumper en wielen */}
      <rect x="4" y="45" width="59" height="4" rx="2" fill={K.mistD} />
      <rect x="60" y="45" width="4" height="4" rx="2" fill={K.staal} />
      <circle cx="16" cy="49" r="7" fill={K.krent} />
      <circle cx="16" cy="49" r="3" fill={K.gouwe} />
      <circle cx="16" cy="49" r="1.2" fill={K.gouweD} />
      <circle cx="49" cy="49" r="7" fill={K.krent} />
      <circle cx="49" cy="49" r="3" fill={K.gouwe} />
      <circle cx="49" cy="49" r="1.2" fill={K.gouweD} />
    </>
  ),
  // Vrijwilligers: het schort aan de haak.
  "/vrijwilligers": (
    <>
      <path d="M24 10c0-5 16-5 16 0v8h-3.500v-7c0-2-9-2-9 0v7H24z" fill={K.oliebol} />
      <path d="M22 16h20l3 12 9 4-3 5-6-2v19a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4V35l-6 2-3-5 9-4z" fill={K.mist} />
      <path d="M22 16h20l1.5 6h-23z" fill={K.mistD} />
      <rect x="24" y="36" width="16" height="12" rx="3" fill={K.papier} />
      <path d="M32 46c-4-3-5-5-3.5-6.5 1.2-1.2 2.8-.5 3.5.8.7-1.3 2.3-2 3.5-.800C37 41 36 43 32 46z" fill={K.feest} />
      <circle cx="27" cy="27" r="1.5" fill={K.papier} />
      <circle cx="37" cy="27" r="1.5" fill={K.papier} />
    </>
  ),
  // Rooster: de ouderwetse planner met ringband en leeslint.
  "/rooster": (
    <>
      <rect x="8" y="10" width="48" height="46" rx="4" fill={K.feestD} />
      <rect x="11" y="13" width="42" height="40" rx="2" fill={K.papier} />
      <rect x="11" y="13" width="42" height="9" fill={K.feest} />
      <rect x="31" y="13" width="2" height="40" fill={K.staal} />
      {[18, 26, 38, 46].map((x) => (
        <rect key={x} x={x - 1.5} y="6" width="3" height="10" rx="1.5" fill={K.staalD} />
      ))}
      <rect x="15" y="27" width="12" height="2.5" rx="1.250" fill={K.staal} />
      <rect x="15" y="33" width="9" height="2.5" rx="1.250" fill={K.staal} />
      <rect x="15" y="39" width="12" height="2.5" rx="1.250" fill={K.staal} />
      <rect x="36" y="26" width="6" height="6" rx="1.5" fill={K.gouwe} />
      <rect x="44" y="26" width="6" height="6" rx="1.5" fill={K.mist} />
      <rect x="36" y="34" width="6" height="6" rx="1.5" fill={K.lavendel} />
      <rect x="44" y="34" width="6" height="6" rx="1.5" fill={K.kerst} />
      <path d="M40 42h5v17l-2.5-3-2.5 3z" fill={K.gouweD} />
      <rect x="15" y="45" width="8" height="2.5" rx="1.250" fill={K.staal} />
    </>
  ),
  // Bakkerij: de pan met oliebollen.
  "/bakkerij": (
    <>
      <path d="M22 9c-3 3 2 5-1 9M32 6c-3 3 2 5-1 9M42 9c-3 3 2 5-1 9" fill="none" stroke={K.staal} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="22" cy="27" r="7" fill={K.bruin} />
      <circle cx="34" cy="25" r="8" fill={K.licht} />
      <circle cx="45" cy="28" r="6" fill={K.bruin} />
      <circle cx="31" cy="22" r="1.2" fill={K.papier} />
      <circle cx="36" cy="21" r="1" fill={K.papier} />
      <ellipse cx="21" cy="26" rx="1.6" ry="1.2" fill={K.krent} />
      <path d="M8 30h48v16a10 10 0 0 1-10 10H18A10 10 0 0 1 8 46z" fill={K.krent} />
      <path d="M8 30h48v5H8z" fill={K.oliebol} />
      <rect x="1" y="33" width="9" height="5" rx="2.5" fill={K.oliebol} />
      <rect x="54" y="33" width="9" height="5" rx="2.5" fill={K.oliebol} />
      <rect x="15" y="41" width="3" height="9" rx="1.5" fill={K.oliebol} />
    </>
  ),
  // Kosten: de knip, het ouderwetse beursje.
  "/kosten": (
    <>
      <path d="M10 26c0-4 6-6 22-6s22 2 22 6v6c3 5 4 10 4 14 0 8-6 12-14 12H20c-8 0-14-4-14-12 0-4 1-9 4-14z" fill={K.kerst} />
      <path d="M10 32c8 3 14 4 22 4s14-1 22-4c3 5 4 10 4 14 0 8-6 12-14 12H20c-8 0-14-4-14-12 0-4 1-9 4-14z" fill={K.kerstD} opacity=".45" />
      <rect x="8" y="22" width="48" height="6" rx="3" fill={K.gouweD} />
      <circle cx="27" cy="17" r="5" fill={K.gouwe} />
      <circle cx="37" cy="17" r="5" fill={K.gouwe} />
      <circle cx="27" cy="17" r="2" fill={K.gouweD} />
      <circle cx="37" cy="17" r="2" fill={K.gouweD} />
      <circle cx="32" cy="45" r="8" fill={K.gouwe} />
      <path d="M35 41.500c-3-1.5-6 .5-6 3.500s3 5 6 3.500M27.5 44h5M27.5 46.500h5" fill="none" stroke={K.gouweD} strokeWidth="1.8" strokeLinecap="round" />
    </>
  )
};

icons["/bezorger"] = icons["/routes"];
icons["/pakbonnen"] = icons["/inpakken"];

export const hasPageIcon = (path: string) => path in icons;

export function PageIcon({ path, className = "h-14 w-14" }: { path: string; className?: string }) {
  if (!icons[path]) return null;
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={`shrink-0 ${className}`}>
      {icons[path]}
    </svg>
  );
}
