import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { LanguageProvider } from "./LanguageProvider.jsx";
import { bridge } from "./runtime.js";
import "./app-styles.js";

const root = document.getElementById("root");
// An already-installed host script can outlive an update to the iframe.
// Establish focus once on entry, never on film changes or after typing.
if (bridge && window.top !== window && !document.hasFocus()) {
  root.tabIndex = -1;
  root.focus({ preventScroll: true });
}

createRoot(root).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>,
);
