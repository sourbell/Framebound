import React from "react";
import { createRoot } from "react-dom/client";
import { isHosted } from "./cloud.js";
import "@fontsource-variable/noto-sans-sc";
import "../app-styles.js";
import "./family.css";

// The private runtime derives its storage scope once. It must not be
// imported until a verified user has opened a specific library.
const root = createRoot(document.getElementById("root"));
const start = async () => {
  const Component = isHosted
    ? (await import("./Gate.jsx")).Gate
    : (await import("./Household.jsx")).Family;
  root.render(
    <React.StrictMode>
      <Component />
    </React.StrictMode>,
  );
};
start().catch(() => {
  document.getElementById("root").textContent =
    "帧藏加载失败，请刷新页面后重试。";
});
