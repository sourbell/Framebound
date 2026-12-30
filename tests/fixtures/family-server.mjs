// Run manually after build:family. No live collection requests or real IDs.
// For each member the first import succeeds, the second is interrupted by
// a login wall, then the third pauses long enough to test Stop or Reload.
import { createFamilyServer } from "../../family/server.mjs";
import { household } from "../../family/household.mjs";
import { setTimeout as wait } from "node:timers/promises";

const members = new Map([
  ["lan", 1295399],
  ["qing", 1292760],
]);
const films = {
  1291557: "花样年华",
  1295399: "七武士",
  1292760: "贵妇失踪记",
  82000001: "长夜 · 测试片",
};
const attempts = new Map();
function mockPage(account, list, id) {
  return new Response(
    '<html><body><div id="db-usr-profile"><a href="/people/' +
      account +
      '/">主页</a></div><h1>样本' +
      (list === "collect" ? "看过" : "想看") +
      ' (1)</h1><div class="grid-view"><div class="item" data-type="movie"><li class="title"><a href="/subject/' +
      id +
      '/">' +
      films[id] +
      '</a></li><span class="intro">' +
      ({ 1291557: 2000, 1295399: 1954, 1292760: 1938 }[id] || "") +
      '</span><span class="date">2026-07-22</span></div></div></body></html>',
    { headers: { "content-type": "text/html" } },
  );
}
async function request(url, { signal }) {
  const [, , account, list] = url.pathname.split("/");
  if (!members.has(account)) return new Response(null, { status: 404 });
  if (list === "collect")
    attempts.set(account, 1 + (attempts.get(account) ?? 0));
  const n = attempts.get(account);
  const id =
    list === "collect"
      ? process.env.FAMILY_UNLISTED === "1"
        ? 82000001
        : 1291557
      : members.get(account);
  if (list === "wish" && n === 2) return new Response(null, { status: 403 });
  if (list === "wish" && n === 3) await wait(60000, null, { signal });
  return mockPage(account, list, id);
}
const app = createFamilyServer({ home: household({ request, interval: 400 }) });
app.listen(0, "127.0.0.1", () =>
  console.log("仅合成数据 http://127.0.0.1:" + app.address().port + "/"),
);
