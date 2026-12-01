import { React } from "./vendor.js";
import { createFakeServer, ServerPanel, Shell, ErrorBoundary, mount } from "./shared.js";
const { use, useState, Suspense, useEffect, useSyncExternalStore } = React;
const server = createFakeServer({ latency: 1e3, jitter: 0.15 });
const ME = { id: 1, name: "\uAE40\uB9AC\uC561\uD2B8", grade: "GOLD", point: 12400, coupon: 3 };
const ORDERS = [
  { id: "ORD-24112", item: "\uBB34\uC120 \uD0A4\uBCF4\uB4DC K8", price: 89e3, status: "\uBC30\uC1A1 \uC911" },
  { id: "ORD-24087", item: "USB-C \uD5C8\uBE0C 7in1", price: 42e3, status: "\uBC30\uC1A1 \uC644\uB8CC" },
  { id: "ORD-23990", item: "\uBAA8\uB2C8\uD130 \uC554 \uB4C0\uC5BC", price: 67e3, status: "\uAD6C\uB9E4 \uD655\uC815" }
];
const RECS = [
  { id: 501, name: "\uD0A4\uCEA1 \uC138\uD2B8 PBT", price: 32e3 },
  { id: 502, name: "\uB370\uC2A4\uD06C \uB9E4\uD2B8 XL", price: 19e3 },
  { id: 503, name: "\uC190\uBAA9 \uBC1B\uCE68\uB300", price: 15e3 }
];
const SECTIONS = [
  { key: "me", label: "\uB0B4 \uC815\uBCF4", path: "/api/me", factor: 0.6 },
  { key: "orders", label: "\uC8FC\uBB38 \uB0B4\uC5ED", path: "/api/users/1/orders", factor: 1.2 },
  { key: "recs", label: "\uCD94\uCC9C \uC0C1\uD488", path: "/api/users/1/recommendations", factor: 1.8 }
];
function createRunStore() {
  let state = { id: 0, startedAt: 0, entries: {} };
  const listeners = /* @__PURE__ */ new Set();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    start() {
      state = { id: state.id + 1, startedAt: performance.now(), entries: {} };
      emit();
      return state.id;
    },
    mark(key, patch) {
      state = { ...state, entries: { ...state.entries, [key]: { ...state.entries[key], ...patch } } };
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state
  };
}
const runs = createRunStore();
function fetchSection(key) {
  const section = SECTIONS.find((s) => s.key === key);
  const data = { me: ME, orders: ORDERS, recs: RECS }[key];
  const runStartedAt = runs.getSnapshot().startedAt;
  const start = performance.now() - runStartedAt;
  queueMicrotask(() => runs.mark(key, { start, end: null, status: "pending" }));
  const promise = server.request("GET", section.path, { delay: server.getSnapshot().latency * section.factor }, () => data);
  promise.then(
    () => runs.mark(key, { end: performance.now() - runStartedAt, status: "ok" }),
    () => runs.mark(key, { end: performance.now() - runStartedAt, status: "error" })
  );
  return promise;
}
const onceCache = /* @__PURE__ */ new Map();
function once(key, factory) {
  if (!onceCache.has(key)) onceCache.set(key, factory());
  return onceCache.get(key);
}
function useRun() {
  return useSyncExternalStore(runs.subscribe, runs.getSnapshot);
}
function ElapsedTag({ sectionKey }) {
  const { entries } = useRun();
  const entry = entries[sectionKey];
  if (!entry || entry.end == null) return null;
  return /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "+", Math.round(entry.end).toLocaleString(), "ms");
}
function Card({ sectionKey, children }) {
  const section = SECTIONS.find((s) => s.key === sectionKey);
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, section.label), /* @__PURE__ */ React.createElement(ElapsedTag, { sectionKey })), children);
}
function SkeletonCard({ sectionKey }) {
  return /* @__PURE__ */ React.createElement(Card, { sectionKey }, /* @__PURE__ */ React.createElement("div", { className: "skeleton sk-line" }), /* @__PURE__ */ React.createElement("div", { className: "skeleton sk-line short" }), /* @__PURE__ */ React.createElement("div", { className: "skeleton sk-line" }));
}
function ErrorCard({ sectionKey, error, onRetry }) {
  return /* @__PURE__ */ React.createElement(Card, { sectionKey }, /* @__PURE__ */ React.createElement("span", { className: "error-text" }, error.message), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn sm", onClick: onRetry }, "\uB2E4\uC2DC \uC2DC\uB3C4"));
}
function ProfileView({ me }) {
  return /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("strong", null, me.name), /* @__PURE__ */ React.createElement("span", { className: "tag new" }, me.grade)), /* @__PURE__ */ React.createElement("span", { className: "hint" }, "\uD3EC\uC778\uD2B8 ", me.point.toLocaleString(), "P \xB7 \uCFE0\uD3F0 ", me.coupon, "\uC7A5"));
}
function OrdersView({ orders }) {
  return /* @__PURE__ */ React.createElement("ul", { className: "mini-list" }, orders.map((order) => /* @__PURE__ */ React.createElement("li", { key: order.id }, /* @__PURE__ */ React.createElement("span", { className: "mono dim" }, order.id), /* @__PURE__ */ React.createElement("span", { className: "spacer" }, order.item), /* @__PURE__ */ React.createElement("span", { className: "tag" }, order.status))));
}
function RecsView({ recs }) {
  return /* @__PURE__ */ React.createElement("ul", { className: "mini-list" }, recs.map((rec) => /* @__PURE__ */ React.createElement("li", { key: rec.id }, /* @__PURE__ */ React.createElement("span", { className: "spacer" }, rec.name), /* @__PURE__ */ React.createElement("span", { className: "mono" }, rec.price.toLocaleString(), "\uC6D0"))));
}
const VIEWS = {
  me: (data) => /* @__PURE__ */ React.createElement(ProfileView, { me: data }),
  orders: (data) => /* @__PURE__ */ React.createElement(OrdersView, { orders: data }),
  recs: (data) => /* @__PURE__ */ React.createElement(RecsView, { recs: data })
};
function SectionContent({ sectionKey, promise }) {
  const data = use(promise);
  return /* @__PURE__ */ React.createElement(Card, { sectionKey }, VIEWS[sectionKey](data));
}
function ParallelDashboard({ resources, onRetry }) {
  return SECTIONS.map(({ key }) => /* @__PURE__ */ React.createElement(
    ErrorBoundary,
    {
      key: `${key}-${resources[key].version}`,
      fallback: (error) => /* @__PURE__ */ React.createElement(ErrorCard, { sectionKey: key, error, onRetry: () => onRetry(key) })
    },
    /* @__PURE__ */ React.createElement(Suspense, { fallback: /* @__PURE__ */ React.createElement(SkeletonCard, { sectionKey: key }) }, /* @__PURE__ */ React.createElement(SectionContent, { sectionKey: key, promise: resources[key].promise }))
  ));
}
function WaterfallLevel({ runId, index, onRetry }) {
  const { key } = SECTIONS[index];
  const data = use(once(`${runId}:${key}`, () => fetchSection(key)));
  const next = index + 1;
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Card, { sectionKey: key }, VIEWS[key](data)), next < SECTIONS.length && /* @__PURE__ */ React.createElement(WaterfallBoundary, { runId, index: next, onRetry }));
}
function WaterfallBoundary({ runId, index, onRetry }) {
  const rest = SECTIONS.slice(index);
  return /* @__PURE__ */ React.createElement(ErrorBoundary, { fallback: (error) => /* @__PURE__ */ React.createElement(ErrorCard, { sectionKey: SECTIONS[index].key, error, onRetry }) }, /* @__PURE__ */ React.createElement(Suspense, { fallback: rest.map(({ key }) => /* @__PURE__ */ React.createElement(SkeletonCard, { key, sectionKey: key })) }, /* @__PURE__ */ React.createElement(WaterfallLevel, { runId, index, onRetry })));
}
function useNow(active) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return void 0;
    let frame = requestAnimationFrame(function tick() {
      setNow(performance.now());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return now;
}
function Timeline() {
  const { startedAt, entries } = useRun();
  const { latency } = useSyncExternalStore(server.subscribe, server.getSnapshot);
  const list = Object.values(entries);
  const anyPending = list.some((entry) => entry.status === "pending");
  const now = useNow(anyPending);
  const elapsed = now - startedAt;
  const finished = list.length === SECTIONS.length && !anyPending;
  const total = finished ? Math.max(...list.map((entry) => entry.end)) : null;
  const scale = Math.max(latency * 3.6 * 1.25, ...list.map((entry) => entry.end ?? elapsed));
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "\uC694\uCCAD \uD0C0\uC784\uB77C\uC778"), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, total ? `\uC804\uCCB4 \uD45C\uC2DC\uAE4C\uC9C0 ${Math.round(total).toLocaleString()}ms` : "\uBD88\uB7EC\uC624\uB294 \uC911")), /* @__PURE__ */ React.createElement("div", { className: "timeline" }, SECTIONS.map((section) => {
    const entry = entries[section.key];
    const start = entry?.start ?? 0;
    const end = entry ? entry.end ?? elapsed : 0;
    return /* @__PURE__ */ React.createElement("div", { key: section.key, className: "tl-row" }, /* @__PURE__ */ React.createElement("span", { className: "tl-label" }, section.label), /* @__PURE__ */ React.createElement("div", { className: "tl-track" }, entry && /* @__PURE__ */ React.createElement(
      "div",
      {
        className: `tl-bar ${entry.status}`,
        style: { left: `${start / scale * 100}%`, width: `${Math.max(0.5, (end - start) / scale * 100)}%` }
      }
    )));
  })));
}
function loadAll() {
  runs.start();
  return Object.fromEntries(SECTIONS.map(({ key }) => [key, { version: 0, promise: fetchSection(key) }]));
}
function App() {
  const [mode, setMode] = useState("parallel");
  const [resources, setResources] = useState(loadAll);
  const [runId, setRunId] = useState(() => runs.getSnapshot().id);
  function reload(nextMode = mode) {
    setMode(nextMode);
    if (nextMode === "parallel") {
      setResources(loadAll());
    } else {
      onceCache.clear();
      setRunId(runs.start());
    }
  }
  function retrySection(key) {
    setResources((prev) => ({ ...prev, [key]: { version: prev[key].version + 1, promise: fetchSection(key) } }));
  }
  return /* @__PURE__ */ React.createElement(Shell, { title: "\uB9C8\uC774\uD398\uC774\uC9C0 \uB300\uC2DC\uBCF4\uB4DC \uBD88\uB7EC\uC624\uAE30", badge: "use(Promise) + Suspense" }, /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("div", { className: "segmented" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: mode === "parallel" ? "on" : "", onClick: () => reload("parallel") }, "\uBCD1\uB82C: Promise\uB97C \uBA3C\uC800 \uB9CC\uB4E4\uACE0 \uC804\uB2EC"), /* @__PURE__ */ React.createElement("button", { type: "button", className: mode === "waterfall" ? "on" : "", onClick: () => reload("waterfall") }, "\uC6CC\uD130\uD3F4: \uCEF4\uD3EC\uB10C\uD2B8\uB9C8\uB2E4 \uCC28\uB840\uB85C \uC694\uCCAD")), /* @__PURE__ */ React.createElement("span", { className: "spacer" }), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn sm", onClick: () => reload() }, "\uC0C8\uB85C\uACE0\uCE68")), /* @__PURE__ */ React.createElement(Timeline, null), /* @__PURE__ */ React.createElement("div", { className: "dashboard" }, mode === "parallel" ? /* @__PURE__ */ React.createElement(ParallelDashboard, { resources, onRetry: retrySection }) : /* @__PURE__ */ React.createElement(WaterfallBoundary, { key: runId, runId, index: 0, onRetry: () => reload("waterfall") })), /* @__PURE__ */ React.createElement(ServerPanel, { server }));
}
mount(/* @__PURE__ */ React.createElement(App, null), { onCaughtError: () => {
} });
