import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { bridge } from "./runtime.js";
import "@fontsource/instrument-serif";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles.css";
import "./index.css";
import "./panel.css";
import "./journey.css";
import "./sleeve.css";
import "./compact.css";
import "./player.css";
import "./program.css";
import "./catalogue.css";
import "./poll.css";
import "./atlas-layout.css";
import "./catalog-controls.css";
import "./last-film.css";
import "./series.css";
import "./my-collection.css";

const root = document.getElementById("root");
// An already-installed host script can outlive an update to the iframe.
// Establish focus once on entry, never on film changes or after typing.
if (bridge && window.top !== window && !document.hasFocus()) {
  root.tabIndex = -1;
  root.focus({ preventScroll: true });
}

createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
