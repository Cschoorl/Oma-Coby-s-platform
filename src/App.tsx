import { useEffect, useState } from "react";
import { backend, type Session } from "./data/backend";
import type { DashboardState, Role } from "./types/dashboard";
import { LoginPage } from "./features/auth/LoginPage";
import { CostsPage } from "./features/costs/CostsPage";
import { OrdersAdminPage } from "./features/orders/OrdersAdminPage";
import { PackingPage } from "./features/packing/PackingPage";
import { BakeryPage } from "./features/bakery/BakeryPage";
import { BakerPage } from "./features/bakery/BakerPage";
import { PackingSlipsPage } from "./features/packing/PackingSlipsPage";
import { PrintStationPage } from "./features/packing/PrintStationPage";
import { CourierPage } from "./features/routes/CourierPage";
import { PageIcon } from "./components/PageIcon";
import { RoosterPage } from "./features/rooster/RoosterPage";
import { RoutesPage } from "./features/routes/RoutesPage";
import { StatsPage } from "./features/stats/StatsPage";
import { SignupPage } from "./features/volunteers/SignupPage";
import { VolunteersPage } from "./features/volunteers/VolunteersPage";
import { BusinessAdminPage } from "./features/business/BusinessAdminPage";
import { BusinessOrderPage, LangSwitch } from "./features/business/BusinessOrderPage";
import { WallOfFamePage } from "./features/wallOfFame/WallOfFamePage";
import { WallAdmin } from "./features/wallOfFame/WallAdmin";
import { Notice, Skeleton, Toaster, ghostButton } from "./components/ui";
import { Avatar, setAvatarRoster } from "./components/Avatar";
import logoUrl from "./assets/logo-oliebollenbar.svg";
import { applyAgenda } from "./config";
import { navigate, useRoute } from "./lib/router";
import { loadSession, saveSession } from "./lib/session";
import { clearSnapshots, useDashboard } from "./lib/useDashboard";
import { useAutoUpdate } from "./lib/useAutoUpdate";

interface NavItem {
  path: string;
  label: string;
  /** One line under the page title. */
  description: string;
  roles: Role[];
  /** Reachable by link only (not in the menu). */
  hidden?: boolean;
  /** Other name and line for inpakkers and bezorgers. */
  asVolunteer?: { label: string; description: string };
}

const NAV: NavItem[] = [
  { path: "/orders", label: "Bestellingen", description: "Opmerkingen beoordelen en klantbevestigingen versturen.", roles: ["beheer"] },
  { path: "/zakelijk", label: "Zakelijk", description: "Aanvragen van het zakelijke bestelformulier nakijken, bevestigen of afwijzen.", roles: ["beheer"] },
  { path: "/muur", label: "Wall of fame", description: "Wie er met toestemming op de muur hangt, en de logo's nakijken. Nooit bedragen.", roles: ["beheer"] },
  { path: "/tussenstand", label: "Tussenstand", description: "Hoe ver zijn we op weg naar het doel?", roles: ["beheer"] },
  { path: "/inpakken", label: "Inpakken", description: "Pak een order, vink MET en ZONDER af, dan TOTAAL, en rond af.", roles: ["beheer", "inpakker"] },
  { path: "/routes", label: "Routes", description: "Wie rijdt wat, en in welke volgorde.", roles: ["beheer"] },
  { path: "/vrijwilligers", label: "Vrijwilligers", description: "Wie kan wanneer: per vrijwilliger en per dag, met contactgegevens.", roles: ["beheer"] },
  { path: "/rooster", label: "Rooster", description: "Wie staat wanneer.", roles: ["beheer"] },
  { path: "/bakkerij", label: "Bakkerij", description: "De bestellijst voor morgen naar de bakker sturen, en goedkeuren wat er echt gebakken is.", roles: ["beheer"] },
  { path: "/bezorger", label: "Bezorgen", description: "Je stops van vandaag, in de beste volgorde.", roles: ["bezorger"] },
  {
    path: "/kosten",
    label: "Kosten",
    description: "Bon declareren en de status volgen; beheer keurt goed en betaalt uit.",
    // Every volunteer can hand in a receipt (Mark, 7 december): the script allowed inpakkers already.
    roles: ["beheer", "inpakker", "bezorger", "helper"],
    // Volunteers only hand in receipts; beheer also approves and pays.
    asVolunteer: { label: "Kosten indienen", description: "Maak een foto van je bon, dien hem in en volg de status." }
  },
  { path: "/pakbonnen", label: "Pakbonnen", description: "Per order een pakbon om te printen en bij de doos te leggen.", roles: ["beheer", "inpakker"], hidden: true },
  { path: "/printstation", label: "Printstation", description: "Laat dit openstaan op de laptop met de DYMO.", roles: ["beheer", "inpakker"], hidden: true }
];

/** Pages without login; a logged-in visitor can open them too. */
const PUBLIC = ["/aanmelden", "/bestellen", "/wall-of-fame", "/bakker"];

/** On the zakelijk.… domain only the business order form is reachable; the dashboard stays on the other domains. */
const ORDER_FORM_ONLY = window.location.hostname.startsWith("zakelijk.");

const HOME: Record<Role, string> = { beheer: "/orders", inpakker: "/inpakken", bezorger: "/bezorger", helper: "/kosten" };

const roleLabel: Record<Role, string> = { beheer: "Beheer", inpakker: "Inpakker", bezorger: "Bezorger", helper: "Helper" };

function Brand() {
  return (
    <a href="#/" className="block shrink-0" aria-label="Oma Coby's Oliebollenbar, naar de startpagina">
      <img src={logoUrl} alt="Oma Coby's Oliebollenbar" className="h-auto w-28" />
    </a>
  );
}

function DemoPill() {
  if (backend.kind !== "demo") return null;
  return (
    <span className="rounded bg-gouwe px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-krent" title={backend.notice}>
      Demo
    </span>
  );
}

/** Everyone with a name in the dashboard: volunteers, packers, couriers and whoever is logged in. */
function rosterNames(state: DashboardState, me: string): string[] {
  return [
    me,
    ...state.volunteers.map((v) => v.name),
    ...Object.values(state.packing).flatMap((p) => [p.claimedBy, p.packedBy]),
    ...Object.values(state.meta).map((m) => m.courier),
    ...state.orders.map((o) => o.supplierName),
    ...Object.values(state.delivery).map((d) => d.deliveredBy)
  ];
}

function App() {
  const route = useRoute();
  const [session, setSession] = useState<Session | null>(loadSession);
  const [menuOpen, setMenuOpen] = useState(false);
  const dashboard = useDashboard(session);
  // A page that stays open (a phone at the packing table, the printstation) loads a newer version by itself.
  // Not on the public forms: someone filling in an order or a signup keeps their page.
  const update = useAutoUpdate(Boolean(session) && !ORDER_FORM_ONLY && !PUBLIC.includes(route.path), dashboard.saving);

  // Each role's start page comes first in its menu; the rest keeps the NAV order.
  const allowed = session
    ? NAV.filter((item) => item.roles.includes(session.role))
        .sort((a, b) => Number(b.path === HOME[session.role]) - Number(a.path === HOME[session.role]))
        .map((item) => (item.asVolunteer && session.role !== "beheer" ? { ...item, ...item.asVolunteer } : item))
    : [];
  const current = allowed.find((item) => item.path === route.path);

  useEffect(() => {
    if (ORDER_FORM_ONLY) return;
    // The rooster used to be the page Agenda: old links still arrive.
    if (session && !PUBLIC.includes(route.path) && !current) navigate(route.path === "/agenda" && session.role === "beheer" ? "/rooster" : HOME[session.role]);
  }, [session, route.path, current]);

  useEffect(() => setMenuOpen(false), [route.path]);

  function login(next: Session) {
    saveSession(next);
    setSession(next);
  }

  function logout() {
    clearSnapshots();
    saveSession(null);
    setSession(null);
  }

  // Pages without login (signup, login) get a simple centred layout.
  const simpleShell = (content: React.ReactNode, wide: boolean | "xl" = false, extra?: React.ReactNode) => {
    // The order form is wider ("xl"), so its summary fits beside the packages.
    const width = wide === "xl" ? "max-w-[1360px]" : wide ? "max-w-6xl" : "max-w-3xl";
    return (
    <div className="min-h-screen bg-meel">
      <header className="border-b border-lijn bg-papier">
        <div className={`mx-auto flex h-16 items-center justify-between px-4 ${width}`}>
          <Brand />
          <div className="flex items-center gap-2">
            <DemoPill />
            {extra}
          </div>
        </div>
      </header>
      <main className={`mx-auto grid grid-cols-[minmax(0,1fr)] gap-4 px-4 py-6 ${width}`}>{content}</main>
      <Toaster />
    </div>
    );
  };

  if (ORDER_FORM_ONLY) return simpleShell(<BusinessOrderPage />, "xl", <LangSwitch />);
  if (route.path === "/aanmelden") {
    const editing = route.params.get("wijzig");
    // Beheer who opened a signup from Vrijwilligers ("Aanmelding aanpassen") gets a way back; a volunteer with their own link has no session.
    const back = editing && session?.role === "beheer" ? <a className={ghostButton} href="#/vrijwilligers">Terug naar Vrijwilligers</a> : undefined;
    return simpleShell(<SignupPage key={editing ?? ""} editToken={editing} />, false, back);
  }
  if (route.path === "/bestellen") return simpleShell(<BusinessOrderPage />, "xl", <LangSwitch />);
  // The baker's overview: no login, the key in the link is the access.
  if (route.path === "/bakker") return simpleShell(<BakerPage linkKey={route.params.get("k")} />);
  if (route.path === "/wall-of-fame") {
    // ?embed=1: only the wall, for an iframe on the website.
    if (route.params.get("embed")) return <div className="min-h-screen bg-meel p-2"><WallOfFamePage embed /></div>;
    return simpleShell(<WallOfFamePage />, true);
  }
  if (!session) return simpleShell(<LoginPage onLogin={login} />);

  const { state, error, lastSync, saving, run } = dashboard;

  let page: React.ReactNode = null;
  // The signup options and targets follow the Agenda tab of the Sheet.
  if (state) applyAgenda(state.agenda);
  // Everyone the dashboard knows gets their own outfit; see components/Avatar.tsx.
  if (state) setAvatarRoster(rosterNames(state, session.name));
  if (state) {
    switch (current?.path) {
      case "/inpakken":
        page = <PackingPage state={state} session={session} run={run} />;
        break;
      case "/orders":
        page = <OrdersAdminPage state={state} session={session} run={run} />;
        break;
      case "/zakelijk":
        page = <BusinessAdminPage state={state} session={session} run={run} />;
        break;
      case "/muur":
        page = <WallAdmin state={state} session={session} run={run} />;
        break;
      case "/routes":
        page = <RoutesPage state={state} session={session} run={run} isDemo={backend.kind === "demo"} />;
        break;
      case "/bezorger":
        page = <CourierPage state={state} session={session} run={run} name={route.params.get("naam")} date={route.params.get("datum")} />;
        break;
      case "/bakkerij":
        page = <BakeryPage state={state} session={session} run={run} />;
        break;
      case "/tussenstand":
        page = <StatsPage state={state} />;
        break;
      case "/kosten":
        page = <CostsPage state={state} session={session} run={run} />;
        break;
      case "/vrijwilligers":
        page = <VolunteersPage state={state} session={session} run={run} />;
        break;
      case "/printstation":
        page = <PrintStationPage state={state} session={session} run={run} launched={route.params.get("station") === "1"} />;
        break;
      case "/pakbonnen":
        page = <PackingSlipsPage state={state} date={route.params.get("datum")} />;
        break;
      case "/rooster":
        page = <RoosterPage state={state} session={session} run={run} />;
        break;
    }
  }

  const menu = allowed.filter((item) => !item.hidden);
  const liveDot = error ? "bg-feest shadow-[0_0_0_3px_#fbe5dd]" : lastSync ? "bg-kerst shadow-[0_0_0_3px_#e7efd8]" : "bg-lijn-2";

  return (
    <div className="min-h-screen bg-meel">
      <header className="sticky top-0 z-30 border-b border-lijn bg-papier/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Brand />
          <div className="flex items-center gap-3 text-xs text-muted">
            <DemoPill />
            <span className="inline-flex items-center gap-1.5" title={lastSync ? `Bijgewerkt ${lastSync.toLocaleTimeString("nl-NL")}` : undefined}>
              <span className={`inline-block h-2 w-2 rounded-full ${liveDot}`} />
              <span className="hidden sm:inline">{saving ? "Opslaan…" : error ? "Geen verbinding" : lastSync ? "Live" : state ? "Bijwerken…" : "Verbinden…"}</span>
            </span>
            <span className="hidden items-center gap-2 text-krent sm:inline-flex">
              <Avatar name={session.name} size={28} />
              <span>
                <b>{session.name}</b> · {roleLabel[session.role]}
              </span>
            </span>
            <button type="button" className="hidden rounded-md px-2 py-1 font-bold text-oliebol underline decoration-lijn-2 underline-offset-4 hover:text-krent sm:inline" onClick={logout}>
              Uitloggen
            </button>
            <button
              type="button"
              className="rounded-md bg-vul px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-krent sm:hidden"
              aria-expanded={menuOpen}
              aria-controls="menu-raster"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? "Sluiten" : "Menu"}
            </button>
          </div>
        </div>
        {/* Laptop: tabs. Telefoon: een raster achter de Menu-knop, nooit zijwaarts scrollen. */}
        <nav className="mx-auto hidden max-w-6xl flex-wrap gap-x-1 px-3 sm:flex" aria-label="Hoofdmenu">
          {menu.map((item) => (
            <a
              key={item.path}
              href={`#${item.path}`}
              aria-current={current?.path === item.path ? "page" : undefined}
              className={`border-b-[3px] px-2.5 pb-2 pt-2.5 text-xs font-bold uppercase tracking-[0.08em] transition ${
                current?.path === item.path ? "border-feest text-krent" : "border-transparent text-muted hover:text-krent"
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
        {menuOpen ? (
          <nav id="menu-raster" className="grid grid-cols-3 gap-1.5 px-3.5 pb-3.5 sm:hidden" aria-label="Hoofdmenu">
            {menu.map((item) => (
              <a
                key={item.path}
                href={`#${item.path}`}
                aria-current={current?.path === item.path ? "page" : undefined}
                className={`grid min-h-[72px] content-center justify-items-center gap-1 rounded-kaart px-1 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                  current?.path === item.path ? "bg-gouwe-100 text-krent" : "bg-vul text-krent"
                }`}
              >
                {/* The same drawn icon as next to the page title on a laptop. */}
                <PageIcon path={item.path} className="h-9 w-9" />
                {item.label}
              </a>
            ))}
            <button type="button" className="grid min-h-[72px] content-center justify-items-center gap-1 rounded-kaart bg-vul px-1 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-krent" onClick={logout}>
              <span className="grid h-9 w-9 place-items-center font-display text-[26px] leading-none tracking-normal text-feest">×</span>
              Uitloggen
            </button>
            <p className="col-span-3 flex items-center justify-center gap-1.5 pt-1 text-xs text-muted">
              <Avatar name={session.name} size={22} />
              Ingelogd als <b className="text-krent">{session.name}</b> · {roleLabel[session.role]}
            </p>
          </nav>
        ) : null}
      </header>

      {/* minmax(0, 1fr): wide tables scroll inside their card instead of widening the page on phones. */}
      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-5 px-4 py-6">
        {current ? (
          <div className="flex items-center gap-4 print:hidden">
            <PageIcon path={current.path} className="h-16 w-16" />
            <div className="grid gap-1">
              <h1 className="font-display text-[40px] uppercase leading-none tracking-wide text-krent">{current.label}</h1>
              <p className="text-sm text-oliebol">{current.description}</p>
            </div>
          </div>
        ) : null}
        {update.waiting ? (
          <div className="print:hidden">
            <Notice tone="info">
              Er is een nieuwe versie van het platform. Die laadt vanzelf zodra je even niets doet.{" "}
              <button type="button" className="font-bold underline underline-offset-2" onClick={update.reloadNow}>
                Nu verversen
              </button>
            </Notice>
          </div>
        ) : null}
        {error && !state ? (
          <Notice tone="error">
            {error}
            {/toegang/i.test(error) ? (
              <>
                {" "}
                <button type="button" className="font-semibold underline" onClick={logout}>
                  Opnieuw inloggen
                </button>
              </>
            ) : null}
          </Notice>
        ) : null}
        {error && state ? <Notice tone="warning">Verbinding verbroken, je ziet de laatst bekende stand. ({error})</Notice> : null}
        {!state && !error ? <Skeleton /> : null}
        {page}
        {backend.kind === "demo" ? <p className="pt-2 text-center text-xs text-muted">Demo-modus: {backend.notice}</p> : null}
        <p className="text-center text-[10px] text-muted/70 print:hidden">
          Versie {new Date(__BUILD_TIME__).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </p>
      </main>
      <Toaster />
    </div>
  );
}

export default App;
