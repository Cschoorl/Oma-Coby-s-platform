import React from "react";
import ReactDOM from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import App from "./App";
import "./styles.css";

// The share link for volunteers is …/aanmelden/ (public/aanmelden/index.html, with its own link preview). Where a host
// serves the app itself for …/aanmelden, go to the form all the same.
if (!location.hash && /\/aanmelden\/?$/.test(location.pathname)) {
  location.replace(location.pathname.replace(/aanmelden\/?$/, "") + "#/aanmelden");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    {/* Vercel Web Analytics: cookieloos, dus geen toestemming nodig. */}
    <Analytics />
  </React.StrictMode>
);
