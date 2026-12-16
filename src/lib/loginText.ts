import type { LoginCodes } from "../types/dashboard";

/*
 * The login lines under a WhatsApp message to a volunteer (Mark, 7 december): the link to the platform,
 * the name to log in with and the code of their role, so nobody has to ask for it. The codes come with the
 * state for beheer only (the bezorgerscode opens the customer addresses); while the live script does not
 * send them yet, the line names the code without giving it. The roostermail of the script writes the same
 * lines (rosterLoginText_ in apps-script/Code.gs).
 */

export type LoginRole = "inpakker" | "bezorger";

/** The platform without a page, as the volunteers get it: "https://cschoorl.github.io/Oma-Coby-s-platform/". */
export function platformLink(): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}`;
}

const CODE_NAME: Record<LoginRole, string> = { inpakker: "inpakkerscode", bezorger: "bezorgerscode" };
const TASK: Record<LoginRole, string> = { inpakker: "inpakken", bezorger: "bezorgen" };

/** Which codes a message needs: inpakken shifts the inpakkerscode, bezorgen shifts the bezorgerscode. */
export function loginRoles(shifts: Array<{ role: string }>): LoginRole[] {
  const roles: LoginRole[] = [];
  if (shifts.some((s) => s.role === "inpakken")) roles.push("inpakker");
  if (shifts.some((s) => s.role === "autokoerier")) roles.push("bezorger");
  return roles;
}

/** "Inloggen op het platform: …", "Naam: je eigen voor- en achternaam", "Code: …"; nothing without a role. */
export function loginLines(roles: LoginRole[], codes?: LoginCodes): string[] {
  const unique = roles.filter((r, i) => roles.indexOf(r) === i);
  if (unique.length === 0) return [];
  const codeOf = (r: LoginRole) => codes?.[r] || `de ${CODE_NAME[r]}`;
  return [
    `Inloggen op het platform: ${platformLink()}`,
    "Naam: je eigen voor- en achternaam",
    ...(unique.length === 1 ? [`Code: ${codeOf(unique[0])}`] : unique.map((r) => `Code voor ${TASK[r]}: ${codeOf(r)}`))
  ];
}

/**
 * What an access code is compared on: capitals, spaces and the kind of dash or quote do not count (Michael,
 * 16 december: a code of fifteen characters with a capital and dashes, typed blind). The same rule as
 * codeKey_ in apps-script/Code.gs.
 */
export function codeKey(code: string): string {
  return tidyCode(code).toLowerCase();
}

/** The code as typed, without spaces and with a plain dash and quote: what a phone keyboard may have changed. */
export function tidyCode(code: string): string {
  return code
    .replace(/\s+/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019\u201B\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}
