import { React } from "./vendor.js";
import { createFakeServer, ServerPanel, Shell, mount } from "./shared.js";
const { useState, useEffect, useEffectEvent } = React;
const server = createFakeServer();
const ROOMS = [
  { key: "order", label: "\uC8FC\uBB38 \uBB38\uC758" },
  { key: "delivery", label: "\uBC30\uC1A1 \uBB38\uC758" },
  { key: "refund", label: "\uD658\uBD88 \uBB38\uC758" }
];
function createConnection(panel, room) {
  let timer = null;
  let onConnected = () => {
  };
  return {
    on(event, handler) {
      if (event === "connected") onConnected = handler;
    },
    connect() {
      server.event("OPEN", `wss://chat.devstore.example/${room}`, `${panel} \uC5F0\uACB0 \uC694\uCCAD`);
      timer = setTimeout(() => {
        server.event("MSG", `wss://chat.devstore.example/${room}`, `${panel} \uC5F0\uACB0 \uC644\uB8CC`);
        onConnected();
      }, 500);
    },
    disconnect() {
      clearTimeout(timer);
      server.event("CLOSE", `wss://chat.devstore.example/${room}`, `${panel} \uC5F0\uACB0 \uB04A\uC74C`);
    }
  };
}
function Toast({ toast }) {
  if (!toast) return /* @__PURE__ */ React.createElement("div", { className: "chat-toast empty-toast" }, "\uC5F0\uACB0 \uB300\uAE30 \uC911");
  return /* @__PURE__ */ React.createElement("div", { key: toast.id, className: `chat-toast ${toast.theme}` }, toast.text);
}
function useCounter() {
  const [count, setCount] = useState(0);
  return [count, () => setCount((n) => n + 1)];
}
function LegacyChat({ room, theme, nickname }) {
  const [toast, setToast] = useState(null);
  const [connections, addConnection] = useCounter();
  useEffect(() => {
    const connection = createConnection("\uAE30\uC874 \uBC29\uC2DD", room);
    connection.on("connected", () => {
      addConnection();
      setToast({ id: Date.now(), theme, text: `${nickname}\uB2D8, ${roomLabel(room)} \uC0C1\uB2F4\uC5D0 \uC5F0\uACB0\uB418\uC5C8\uC2B5\uB2C8\uB2E4.` });
    });
    connection.connect();
    return () => connection.disconnect();
  }, [room, theme, nickname]);
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "useEffect \uD558\uB098\uB85C \uCC98\uB9AC"), /* @__PURE__ */ React.createElement("span", { className: "tag old" }, "deps: room, theme, nickname")), /* @__PURE__ */ React.createElement(Toast, { toast }), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uC5F0\uACB0 \uD69F\uC218 ", connections, "\uBC88"));
}
function EffectEventChat({ room, theme, nickname }) {
  const [toast, setToast] = useState(null);
  const [connections, addConnection] = useCounter();
  const onConnected = useEffectEvent(() => {
    addConnection();
    setToast({ id: Date.now(), theme, text: `${nickname}\uB2D8, ${roomLabel(room)} \uC0C1\uB2F4\uC5D0 \uC5F0\uACB0\uB418\uC5C8\uC2B5\uB2C8\uB2E4.` });
  });
  useEffect(() => {
    const connection = createConnection("useEffectEvent", room);
    connection.on("connected", () => onConnected());
    connection.connect();
    return () => connection.disconnect();
  }, [room]);
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "useEffectEvent\uB85C \uBD84\uB9AC"), /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "deps: room")), /* @__PURE__ */ React.createElement(Toast, { toast }), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uC5F0\uACB0 \uD69F\uC218 ", connections, "\uBC88"));
}
const roomLabel = (key) => ROOMS.find((room) => room.key === key).label;
function App() {
  const [room, setRoom] = useState("order");
  const [theme, setTheme] = useState("dark");
  const [nickname, setNickname] = useState("\uAE40\uB9AC\uC561\uD2B8");
  return /* @__PURE__ */ React.createElement(Shell, { title: "\uD14C\uB9C8\uB9CC \uBC14\uAFE8\uB294\uB370 \uCC44\uD305\uC774 \uB2E4\uC2DC \uC5F0\uACB0\uB41C\uB2E4", badge: "React 19.2 \xB7 useEffectEvent" }, /* @__PURE__ */ React.createElement("p", { className: "hint" }, /* @__PURE__ */ React.createElement("b", null, "\uC0C1\uB2F4 \uCC44\uB110"), "\uC744 \uBC14\uAFB8\uBA74 \uC591\uCABD \uBAA8\uB450 \uB2E4\uC2DC \uC5F0\uACB0\uB418\uC5B4\uC57C \uD55C\uB2E4. \uD558\uC9C0\uB9CC ", /* @__PURE__ */ React.createElement("b", null, "\uD14C\uB9C8"), "\uB098 ", /* @__PURE__ */ React.createElement("b", null, "\uB2C9\uB124\uC784"), "\uC740 \uC5F0\uACB0 \uC644\uB8CC \uC54C\uB9BC\uC5D0\uB9CC \uC4F0\uC774\uB294 \uAC12\uC774\uB2E4. \uB450 \uAC12\uC744 \uBC14\uAFE8\uC744 \uB54C \uC11C\uBC84 \uB85C\uADF8\uC5D0 ", /* @__PURE__ */ React.createElement("code", null, "CLOSE"), ", ", /* @__PURE__ */ React.createElement("code", null, "OPEN"), "\uC774 \uBA87 \uBC88 \uCC0D\uD788\uB294\uC9C0 \uBE44\uAD50\uD55C\uB2E4."), /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "settings" }, /* @__PURE__ */ React.createElement("label", { className: "field" }, /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uC0C1\uB2F4 \uCC44\uB110 (\uC5F0\uACB0\uC5D0 \uD544\uC694\uD55C \uAC12)"), /* @__PURE__ */ React.createElement("div", { className: "segmented" }, ROOMS.map((r) => /* @__PURE__ */ React.createElement("button", { key: r.key, type: "button", className: room === r.key ? "on" : "", onClick: () => setRoom(r.key) }, r.label)))), /* @__PURE__ */ React.createElement("label", { className: "field" }, /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uD14C\uB9C8 (\uC54C\uB9BC\uC5D0\uB9CC \uC4F0\uB294 \uAC12)"), /* @__PURE__ */ React.createElement("div", { className: "segmented" }, ["dark", "light"].map((t) => /* @__PURE__ */ React.createElement("button", { key: t, type: "button", className: theme === t ? "on" : "", onClick: () => setTheme(t) }, t === "dark" ? "\uB2E4\uD06C" : "\uB77C\uC774\uD2B8")))), /* @__PURE__ */ React.createElement("label", { className: "field" }, /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uB2C9\uB124\uC784 (\uC54C\uB9BC\uC5D0\uB9CC \uC4F0\uB294 \uAC12)"), /* @__PURE__ */ React.createElement("input", { className: "input", value: nickname, onChange: (e) => setNickname(e.target.value) })))), /* @__PURE__ */ React.createElement("div", { className: "grid-2" }, /* @__PURE__ */ React.createElement(LegacyChat, { room, theme, nickname }), /* @__PURE__ */ React.createElement(EffectEventChat, { room, theme, nickname })), /* @__PURE__ */ React.createElement(ServerPanel, { server, showFail: false, showLatency: false, title: "\uAC00\uC0C1 WebSocket \uB85C\uADF8" }));
}
mount(/* @__PURE__ */ React.createElement(App, null));
