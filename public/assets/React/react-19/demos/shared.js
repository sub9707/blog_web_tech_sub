import { React, createRoot } from "./vendor.js";
const { useSyncExternalStore, Component } = React;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const clock = () => {
  const d = /* @__PURE__ */ new Date();
  const pad = (n, l = 2) => String(n).padStart(l, "0");
  return `${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
};
const summarize = (body) => {
  if (body === void 0) return "";
  const text = JSON.stringify(body);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
};
function createFakeServer(options = {}) {
  let state = {
    latency: options.latency ?? 1e3,
    jitter: options.jitter ?? 0.2,
    failMode: options.failMode ?? "never",
    logs: []
  };
  const listeners = /* @__PURE__ */ new Set();
  let seq = 0;
  const emit = () => listeners.forEach((listener) => listener());
  const update = (patch) => {
    state = { ...state, ...patch };
    emit();
  };
  const pushLog = (entry) => update({ logs: [entry, ...state.logs].slice(0, 40) });
  const patchLog = (id, patch) => update({ logs: state.logs.map((log) => log.id === id ? { ...log, ...patch } : log) });
  const shouldFail = () => {
    if (state.failMode === "always") return true;
    if (state.failMode === "random") return Math.random() < 0.5;
    return false;
  };
  async function request(method, path, { body, delay, ignoreFail } = {}, handler = () => null) {
    const id = ++seq;
    const startedAt = performance.now();
    const base = delay ?? state.latency;
    const spread = base * state.jitter;
    const duration = Math.max(80, base + (Math.random() * 2 - 1) * spread);
    pushLog({ id, method, path, body: summarize(body), status: "pending", time: clock(), startedAt, duration });
    await wait(duration);
    const ms = Math.round(performance.now() - startedAt);
    if (!ignoreFail && shouldFail()) {
      patchLog(id, { status: "error", code: 500, ms, note: "\uC11C\uBC84 \uB0B4\uBD80 \uC624\uB958" });
      throw new HttpError(500, "\uC11C\uBC84 \uC624\uB958\uB85C \uC694\uCCAD\uC744 \uCC98\uB9AC\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (500)");
    }
    try {
      const result = handler();
      patchLog(id, { status: "ok", code: 200, ms, note: summarize(result) });
      return result;
    } catch (error) {
      const code = error instanceof HttpError ? error.status : 500;
      patchLog(id, { status: "error", code, ms, note: error.message });
      throw error;
    }
  }
  function event(kind, path, note = "") {
    const id = ++seq;
    pushLog({ id, method: kind, path, body: "", status: kind === "CLOSE" ? "closed" : "event", time: clock(), note });
  }
  return {
    request,
    event,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    setLatency: (latency) => update({ latency }),
    setFailMode: (failMode) => update({ failMode }),
    clear: () => update({ logs: [] })
  };
}
function useServer(server) {
  return useSyncExternalStore(server.subscribe, server.getSnapshot);
}
const FAIL_MODES = [
  { value: "never", label: "\uD56D\uC0C1 \uC131\uACF5" },
  { value: "random", label: "50% \uC2E4\uD328" },
  { value: "always", label: "\uD56D\uC0C1 \uC2E4\uD328" }
];
function ServerPanel({ server, showFail = true, showLatency = true, title = "\uAC00\uC0C1 \uC11C\uBC84 \uB85C\uADF8" }) {
  const { latency, failMode, logs } = useServer(server);
  return /* @__PURE__ */ React.createElement("section", { className: "server" }, /* @__PURE__ */ React.createElement("div", { className: "server-head" }, /* @__PURE__ */ React.createElement("span", { className: "server-title" }, /* @__PURE__ */ React.createElement("span", { className: "dot" }), title), /* @__PURE__ */ React.createElement("button", { type: "button", className: "link-btn", onClick: server.clear }, "\uBE44\uC6B0\uAE30")), (showLatency || showFail) && /* @__PURE__ */ React.createElement("div", { className: "server-controls" }, showLatency && /* @__PURE__ */ React.createElement("label", { className: "latency" }, /* @__PURE__ */ React.createElement("span", null, "\uC751\uB2F5 \uC9C0\uC5F0"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "range",
      min: "200",
      max: "3000",
      step: "100",
      value: latency,
      onChange: (e) => server.setLatency(Number(e.target.value))
    }
  ), /* @__PURE__ */ React.createElement("span", { className: "mono" }, latency, "ms")), showFail && /* @__PURE__ */ React.createElement("div", { className: "segmented" }, FAIL_MODES.map((mode) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: mode.value,
      type: "button",
      className: failMode === mode.value ? "on" : "",
      onClick: () => server.setFailMode(mode.value)
    },
    mode.label
  )))), /* @__PURE__ */ React.createElement("ol", { className: "logs" }, logs.length === 0 && /* @__PURE__ */ React.createElement("li", { className: "empty" }, "\uC544\uC9C1 \uC694\uCCAD\uC774 \uC5C6\uC2B5\uB2C8\uB2E4."), logs.map((log) => /* @__PURE__ */ React.createElement("li", { key: log.id, className: `log ${log.status}` }, /* @__PURE__ */ React.createElement("span", { className: "mono time" }, log.time), /* @__PURE__ */ React.createElement("span", { className: `method m-${log.method}` }, log.method), /* @__PURE__ */ React.createElement("span", { className: "mono path" }, log.path, log.body && /* @__PURE__ */ React.createElement("span", { className: "body" }, " ", log.body)), /* @__PURE__ */ React.createElement("span", { className: "mono result" }, log.status === "pending" && /* @__PURE__ */ React.createElement("span", { className: "pending" }, "\uB300\uAE30 \uC911"), log.status === "ok" && `${log.code} \xB7 ${log.ms}ms`, log.status === "error" && `${log.code} \xB7 ${log.ms}ms`, log.status === "event" && log.note, log.status === "closed" && log.note)))));
}
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }
  render() {
    if (this.state.error) {
      return this.props.fallback(this.state.error);
    }
    return this.props.children;
  }
}
function Shell({ title, badge, children }) {
  return /* @__PURE__ */ React.createElement("main", { className: "shell" }, /* @__PURE__ */ React.createElement("header", { className: "shell-head" }, /* @__PURE__ */ React.createElement("h1", null, title), /* @__PURE__ */ React.createElement("span", { className: "badge" }, badge)), children);
}
function mount(element, options) {
  createRoot(document.getElementById("root"), options).render(element);
}
export {
  ErrorBoundary,
  HttpError,
  ServerPanel,
  Shell,
  createFakeServer,
  mount,
  useServer,
  wait
};
