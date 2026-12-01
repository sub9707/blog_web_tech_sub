import { React } from "./vendor.js";
import { createFakeServer, ServerPanel, Shell, mount } from "./shared.js";
const { useState, useActionState, startTransition, useSyncExternalStore } = React;
const server = createFakeServer({ latency: 900, jitter: 0.8 });
function createCartDb() {
  let rows = { legacy: 1, actions: 1 };
  const listeners = /* @__PURE__ */ new Set();
  return {
    set(key, qty) {
      rows = { ...rows, [key]: qty };
      listeners.forEach((listener) => listener());
    },
    reset() {
      rows = { legacy: 1, actions: 1 };
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => rows
  };
}
const cartDb = createCartDb();
function saveQuantity(key, qty) {
  return server.request("PATCH", `/api/cart/${key === "legacy" ? "A" : "B"}`, { body: { qty } }, () => {
    cartDb.set(key, qty);
    return { qty };
  });
}
function useCartDb() {
  return useSyncExternalStore(cartDb.subscribe, cartDb.getSnapshot);
}
function Product({ name, price, qty, intended, serverQty, pending, onMinus, onPlus }) {
  const mismatch = !pending && (qty !== intended || serverQty !== intended);
  return /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("div", { className: "thumb" }), /* @__PURE__ */ React.createElement("div", { className: "stack product-info" }, /* @__PURE__ */ React.createElement("strong", null, name), /* @__PURE__ */ React.createElement("span", { className: "hint" }, price.toLocaleString(), "\uC6D0"))), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn icon", onClick: onMinus }, "-"), /* @__PURE__ */ React.createElement("span", { className: "qty mono" }, qty), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn icon", onClick: onPlus }, "+"), /* @__PURE__ */ React.createElement("span", { className: "spacer" }), /* @__PURE__ */ React.createElement("strong", { className: "mono" }, (price * qty).toLocaleString(), "\uC6D0")), /* @__PURE__ */ React.createElement("div", { className: "row compare" }, /* @__PURE__ */ React.createElement("span", { className: "tag" }, "\uB9C8\uC9C0\uB9C9\uC73C\uB85C \uB204\uB978 \uAC12 ", intended), /* @__PURE__ */ React.createElement("span", { className: "tag" }, "\uD654\uBA74 ", qty), /* @__PURE__ */ React.createElement("span", { className: "tag" }, "\uC11C\uBC84 ", serverQty), pending && /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "\uC694\uCCAD \uCC98\uB9AC \uC911"), mismatch && /* @__PURE__ */ React.createElement("span", { className: "tag err" }, "\uB204\uB978 \uAC12\uACFC \uB2E4\uB984"), !pending && !mismatch && /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "\uC77C\uCE58")));
}
function LegacyCart() {
  const [qty, setQty] = useState(1);
  const [intended, setIntended] = useState(1);
  const [inFlight, setInFlight] = useState(0);
  const { legacy } = useCartDb();
  async function change(delta) {
    const next = Math.max(1, qty + delta);
    setQty(next);
    setIntended(next);
    setInFlight((n) => n + 1);
    try {
      const result = await saveQuantity("legacy", next);
      setQty(result.qty);
    } finally {
      setInFlight((n) => n - 1);
    }
  }
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "useState + async \uD578\uB4E4\uB7EC"), /* @__PURE__ */ React.createElement("span", { className: "tag old" }, "\uAE30\uC874 \uBC29\uC2DD")), /* @__PURE__ */ React.createElement(
    Product,
    {
      name: "\uBB34\uC120 \uD0A4\uBCF4\uB4DC K8",
      price: 89e3,
      qty,
      intended,
      serverQty: legacy,
      pending: inFlight > 0,
      onMinus: () => change(-1),
      onPlus: () => change(1)
    }
  ), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uB3D9\uC2DC\uC5D0 \uB0A0\uC544\uAC04 \uC694\uCCAD ", inFlight, "\uAC1C"));
}
function ActionCart() {
  const [queued, setQueued] = useState(0);
  const [intended, setIntended] = useState(1);
  const { actions } = useCartDb();
  const [qty, dispatch, isPending] = useActionState(async (prevQty, delta) => {
    const next = Math.max(1, prevQty + delta);
    try {
      const result = await saveQuantity("actions", next);
      return result.qty;
    } finally {
      setQueued((n) => n - 1);
    }
  }, 1);
  function change(delta) {
    setIntended((i) => Math.max(1, i + delta));
    setQueued((n) => n + 1);
    startTransition(() => dispatch(delta));
  }
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "useActionState"), /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "React 19")), /* @__PURE__ */ React.createElement(
    Product,
    {
      name: "\uBB34\uC120 \uB9C8\uC6B0\uC2A4 M3",
      price: 39e3,
      qty,
      intended,
      serverQty: actions,
      pending: isPending,
      onMinus: () => change(-1),
      onPlus: () => change(1)
    }
  ), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "\uC21C\uC11C\uB300\uB85C \uCC98\uB9AC \uB300\uAE30 \uC911\uC778 \uC561\uC158 ", queued, "\uAC1C"));
}
function App() {
  const [round, setRound] = useState(0);
  function reset() {
    cartDb.reset();
    server.clear();
    setRound((r) => r + 1);
  }
  return /* @__PURE__ */ React.createElement(Shell, { title: "\uC5F0\uD0C0\uD588\uC744 \uB54C \uC751\uB2F5 \uC21C\uC11C\uAC00 \uB4A4\uC11E\uC774\uB294 \uBB38\uC81C", badge: "useActionState \xB7 \uC21C\uCC28 \uCC98\uB9AC" }, /* @__PURE__ */ React.createElement("p", { className: "hint" }, "\uC591\uCABD \uBAA8\uB450 ", /* @__PURE__ */ React.createElement("b", null, "+ \uBC84\uD2BC\uC744 \uBE60\uB974\uAC8C 5\uBC88 \uC774\uC0C1"), " \uB20C\uB7EC \uBCF8\uB2E4. \uAC00\uC0C1 \uC11C\uBC84\uB294 \uC751\uB2F5 \uC2DC\uAC04\uC774 \uC694\uCCAD\uB9C8\uB2E4 \uD06C\uAC8C \uB2EC\uB77C\uC11C, \uBA3C\uC800 \uBCF4\uB0B8 \uC694\uCCAD\uC774 \uB098\uC911\uC5D0 \uB3C4\uCC29\uD560 \uC218 \uC788\uB2E4. \uAE30\uC874 \uBC29\uC2DD\uC740 \uB9C8\uC9C0\uB9C9\uC5D0 ", /* @__PURE__ */ React.createElement("b", null, "\uB3C4\uCC29\uD55C"), " \uC751\uB2F5\uC73C\uB85C \uD654\uBA74\uC744 \uB36E\uC5B4\uC4F0\uACE0,", /* @__PURE__ */ React.createElement("code", null, "useActionState"), "\uB294 \uC561\uC158\uC744 \uD558\uB098\uC529 \uC21C\uC11C\uB300\uB85C \uC2E4\uD589\uD55C\uB2E4."), /* @__PURE__ */ React.createElement("div", { className: "grid-2", key: round }, /* @__PURE__ */ React.createElement(LegacyCart, null), /* @__PURE__ */ React.createElement(ActionCart, null)), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn sm", onClick: reset }, "\uCC98\uC74C\uBD80\uD130 \uB2E4\uC2DC")), /* @__PURE__ */ React.createElement(ServerPanel, { server, showFail: false }));
}
mount(/* @__PURE__ */ React.createElement(App, null));
