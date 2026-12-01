import { React } from "./vendor.js";
import { createFakeServer, ServerPanel, Shell, mount } from "./shared.js";
const { Activity, useState, useEffect } = React;
const server = createFakeServer({ latency: 400, jitter: 0.3 });
const TABS = [
  { key: "info", label: "\uC0C1\uD488 \uC815\uBCF4" },
  { key: "review", label: "\uB9AC\uBDF0 \uC791\uC131" },
  { key: "stock", label: "\uC2E4\uC2DC\uAC04 \uC7AC\uACE0" }
];
const clock = () => (/* @__PURE__ */ new Date()).toLocaleTimeString("ko-KR", { hour12: false });
function MountedAt() {
  const [mountedAt] = useState(clock);
  return /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uC774 \uD0ED\uC774 \uCC98\uC74C \uB9CC\uB4E4\uC5B4\uC9C4 \uC2DC\uAC01 ", mountedAt);
}
function InfoTab() {
  return /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement(MountedAt, null), /* @__PURE__ */ React.createElement("strong", null, "\uBB34\uC120 \uD0A4\uBCF4\uB4DC K8"), /* @__PURE__ */ React.createElement("span", { className: "hint" }, "\uC800\uC18C\uC74C \uC801\uCD95, \uBE14\uB8E8\uD22C\uC2A4 3\uB300 \uBA40\uD2F0\uD398\uC5B4\uB9C1, \uCD5C\uB300 200\uC2DC\uAC04 \uC0AC\uC6A9"), /* @__PURE__ */ React.createElement("span", { className: "mono" }, "89,000\uC6D0"));
}
function ReviewTab() {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  return /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement(MountedAt, null), /* @__PURE__ */ React.createElement("div", { className: "row stars" }, [1, 2, 3, 4, 5].map((n) => /* @__PURE__ */ React.createElement("button", { key: n, type: "button", className: n <= rating ? "on" : "", onClick: () => setRating(n) }, "\u2605"))), /* @__PURE__ */ React.createElement(
    "textarea",
    {
      className: "textarea",
      placeholder: "\uB9AC\uBDF0\uB97C \uC4F0\uB2E4\uAC00 \uB2E4\uB978 \uD0ED\uC5D0 \uAC14\uB2E4 \uC640 \uBCF8\uB2E4",
      value: text,
      onChange: (e) => setText(e.target.value)
    }
  ), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, text.length, "\uC790 \uC791\uC131 \uC911"));
}
function StockTab({ panel }) {
  const [stock, setStock] = useState(null);
  const [polls, setPolls] = useState(0);
  useEffect(() => {
    let alive = true;
    server.event("OPEN", `/api/products/k8/stock`, `${panel} \uD3F4\uB9C1 \uC2DC\uC791`);
    async function poll() {
      const result = await server.request("GET", `/api/products/k8/stock?from=${panel}`, {}, () => ({
        stock: 8 + Math.floor(Math.random() * 5)
      }));
      if (!alive) return;
      setStock(result.stock);
      setPolls((n) => n + 1);
    }
    poll();
    const timer = setInterval(poll, 2e3);
    return () => {
      alive = false;
      clearInterval(timer);
      server.event("CLOSE", `/api/products/k8/stock`, `${panel} \uD3F4\uB9C1 \uC815\uB9AC`);
    };
  }, [panel]);
  return /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement(MountedAt, null), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("span", { className: "big mono" }, stock ?? "-"), /* @__PURE__ */ React.createElement("span", { className: "hint" }, "\uAC1C \uB0A8\uC74C")), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "2\uCD08\uB9C8\uB2E4 \uAC31\uC2E0 \xB7 \uBC1B\uC740 \uC751\uB2F5 ", polls, "\uBC88"));
}
const CONTENT = {
  info: () => /* @__PURE__ */ React.createElement(InfoTab, null),
  review: () => /* @__PURE__ */ React.createElement(ReviewTab, null),
  stock: (panel) => /* @__PURE__ */ React.createElement(StockTab, { panel })
};
function TabBar({ current, onChange }) {
  return /* @__PURE__ */ React.createElement("div", { className: "tabs" }, TABS.map((tab) => /* @__PURE__ */ React.createElement("button", { key: tab.key, type: "button", className: current === tab.key ? "on" : "", onClick: () => onChange(tab.key) }, tab.label)));
}
function ConditionalPanel() {
  const [tab, setTab] = useState("info");
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "\uC870\uAC74\uBD80 \uB80C\uB354\uB9C1"), /* @__PURE__ */ React.createElement("span", { className: "tag old" }, "{tab === 'review' && <ReviewTab />}")), /* @__PURE__ */ React.createElement(TabBar, { current: tab, onChange: setTab }), /* @__PURE__ */ React.createElement("div", { className: "tab-body" }, CONTENT[tab]("\uC870\uAC74\uBD80")));
}
function ActivityPanel() {
  const [tab, setTab] = useState("info");
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "<Activity>"), /* @__PURE__ */ React.createElement("span", { className: "tag new" }, 'mode="visible" | "hidden"')), /* @__PURE__ */ React.createElement(TabBar, { current: tab, onChange: setTab }), /* @__PURE__ */ React.createElement("div", { className: "tab-body" }, TABS.map(({ key }) => /* @__PURE__ */ React.createElement(Activity, { key, mode: tab === key ? "visible" : "hidden" }, CONTENT[key]("Activity")))));
}
function App() {
  return /* @__PURE__ */ React.createElement(Shell, { title: "\uD0ED\uC744 \uC62E\uACA8\uB3C4 \uC785\uB825\uC774 \uB0A8\uC544 \uC788\uC744\uAE4C", badge: "React 19.2 \xB7 <Activity>" }, /* @__PURE__ */ React.createElement("p", { className: "hint" }, "\uC591\uCABD ", /* @__PURE__ */ React.createElement("b", null, "\uB9AC\uBDF0 \uC791\uC131"), " \uD0ED\uC5D0 \uBCC4\uC810\uACFC \uAE00\uC744 \uC4F0\uACE0 \uB2E4\uB978 \uD0ED\uC5D0 \uB2E4\uB140\uC628\uB2E4. \uADF8\uB2E4\uC74C ", /* @__PURE__ */ React.createElement("b", null, "\uC2E4\uC2DC\uAC04 \uC7AC\uACE0"), " \uD0ED\uC744 \uC5F4\uC5C8\uB2E4 \uB2EB\uC73C\uBA70 \uC11C\uBC84 \uB85C\uADF8\uB97C \uBCF8\uB2E4. \uC228\uACA8\uC9C4 ", /* @__PURE__ */ React.createElement("code", null, "Activity"), "\uB294 \uC0C1\uD0DC\uB294 \uADF8\uB300\uB85C \uB450\uACE0 effect\uB9CC \uC815\uB9AC\uD55C\uB2E4."), /* @__PURE__ */ React.createElement("div", { className: "grid-2" }, /* @__PURE__ */ React.createElement(ConditionalPanel, null), /* @__PURE__ */ React.createElement(ActivityPanel, null)), /* @__PURE__ */ React.createElement(ServerPanel, { server, showFail: false, showLatency: false }));
}
mount(/* @__PURE__ */ React.createElement(App, null));
