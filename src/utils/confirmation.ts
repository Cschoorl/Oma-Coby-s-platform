import type { BusinessOrder } from "../types/business";
import type { Order } from "../types/order";

function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

const euro = (value: number) => value.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });

export function confirmationSubject(order: Order): string {
  return `Bevestiging van je bestelling ${order.id} – Oma Coby's Oliebollenbar`;
}

/** The delivery moment as the customer reads it: no "(op aanvraag)", that is for beheer. */
function momentFor(order: Order, business?: BusinessOrder): string {
  if (order.plannedTime) return `rond ${order.plannedTime}`;
  if (order.fulfilment === "afhalen") return "";
  if (business?.moment === "voor10") return "vóór 10:00";
  if (business?.moment === "voor9") return "vóór 9:00";
  const label = (order.deliveryMoment || "").replace(/\s*\(.*\)\s*$/, "").trim();
  return label ? label.charAt(0).toLowerCase() + label.slice(1) : "";
}

/** What the customer pays, for a business order: the amount of the request, the Partypot and what comes on the invoice. */
function amountLines(business: BusinessOrder): string[] {
  const t = business.totals;
  if (!t.total) return [];
  const lines = ["", `Bedrag: ${euro(t.total)} incl. btw`];
  if (t.donation) lines.push(`Bijdrage aan de Partypot: ${euro(t.donation)}`, `Op de factuur: ${euro(t.invoice)}`);
  if (t.deliveryLater) lines.push("De bezorgkosten per kilometer zitten hier nog niet in; die zetten we apart op de factuur.");
  return lines;
}

/**
 * Default text for a customer confirmation. Deliberately an order confirmation, not an invoice.
 * `business` is the request behind a business order: it adds the delivery moment and the amounts.
 */
export function defaultConfirmation(order: Order, note: string, business?: BusinessOrder): string {
  const name = order.contactPerson || order.locationName || "klant";
  const pickup = order.fulfilment === "afhalen";
  const moment = momentFor(order, business);
  const lines = [
    `Beste ${name},`,
    "",
    "Bedankt voor je bestelling bij Oma Coby's Oliebollenbar! Hierbij bevestigen we wat we voor je klaarzetten.",
    "",
    `Ordernummer: ${order.id}`,
    `${pickup ? "Afhalen op" : "Leverdatum"}: ${formatDate(order.deliveryDate)}${moment ? `, ${moment}` : ""}`,
    pickup
      ? order.pickupLocation
        ? `Afhalen bij: ${order.pickupLocation}`
        : ""
      : `Afleveradres: ${[order.locationName, order.address, `${order.postalCode} ${order.city}`.trim()].filter(Boolean).join(", ")}`,
    "",
    `Oliebollen met krenten: ${order.withRaisins}`,
    `Oliebollen zonder krenten: ${order.withoutRaisins}`,
    `Totaal: ${order.withRaisins + order.withoutRaisins} oliebollen`
  ].filter((line, i, all) => line !== "" || all[i - 1] !== "");
  if (business) lines.push(...amountLines(business));
  if (note) lines.push("", `Opmerking: ${note}`);
  lines.push(
    "",
    "Klopt er iets niet? Antwoord dan op deze e-mail, dan passen we het aan.",
    "",
    business?.totals.total ? "Let op: dit is een bevestiging van je bestelling, geen factuur. De factuur krijg je apart." : "Let op: dit is een bevestiging van je bestelling, geen factuur.",
    "",
    "Hartelijke groet,",
    "Oma Coby's Oliebollenbar"
  );
  return lines.join("\n");
}

/** How beheer confirmed an order without a mail from the platform ("Bevestigd zonder mail"). */
export const MANUAL_WAYS = ["telefonisch", "per eigen mail", "via WhatsApp", "persoonlijk"];
