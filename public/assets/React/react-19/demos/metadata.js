import { React, ReactDOM } from "./vendor.js";
import { createFakeServer, ServerPanel, Shell, mount } from "./shared.js";
const { use, useState, useEffect, useTransition, Suspense } = React;
const { preload } = ReactDOM;
const server = createFakeServer({ latency: 900 });
const PRODUCTS = [
  {
    id: "k8",
    name: "\uBB34\uC120 \uD0A4\uBCF4\uB4DC K8",
    price: 89e3,
    stock: 12,
    image: "./images/product-1.svg",
    description: "\uC800\uC18C\uC74C \uC801\uCD95, \uBE14\uB8E8\uD22C\uC2A4 \uBA40\uD2F0\uD398\uC5B4\uB9C1\uC744 \uC9C0\uC6D0\uD558\uB294 \uD150\uD0A4\uB9AC\uC2A4 \uD0A4\uBCF4\uB4DC"
  },
  {
    id: "m3",
    name: "\uBB34\uC120 \uB9C8\uC6B0\uC2A4 M3",
    price: 39e3,
    stock: 0,
    image: "./images/product-2.svg",
    description: "58g \uCD08\uACBD\uB7C9, \uCD5C\uB300 70\uC2DC\uAC04 \uC0AC\uC6A9 \uAC00\uB2A5\uD55C \uAC8C\uC774\uBC0D \uB9C8\uC6B0\uC2A4"
  },
  {
    id: "hub",
    name: "USB-C \uD5C8\uBE0C 7in1",
    price: 42e3,
    stock: 4,
    image: "./images/product-3.svg",
    description: "4K HDMI, PD 100W \uCDA9\uC804\uC744 \uC9C0\uC6D0\uD558\uB294 \uC54C\uB8E8\uBBF8\uB284 \uD5C8\uBE0C"
  }
];
const productCache = /* @__PURE__ */ new Map();
function fetchProduct(id) {
  if (!productCache.has(id)) {
    const product = PRODUCTS.find((p) => p.id === id);
    productCache.set(id, server.request("GET", `/api/products/${id}`, {}, () => product));
  }
  return productCache.get(id);
}
const preloaded = /* @__PURE__ */ new Set();
function prefetch(product) {
  if (!preloaded.has(product.id)) {
    preloaded.add(product.id);
    preload(product.image, { as: "image" });
    server.event("PRELOAD", product.image, "preload()");
  }
  fetchProduct(product.id);
}
function StockBadge({ stock }) {
  if (stock > 0) return /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "\uC7AC\uACE0 ", stock, "\uAC1C");
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("meta", { name: "robots", content: "noindex" }), /* @__PURE__ */ React.createElement("span", { className: "tag err" }, "\uD488\uC808 \xB7 noindex"));
}
function ProductPage({ id }) {
  const product = use(fetchProduct(id));
  return /* @__PURE__ */ React.createElement("article", { className: "product" }, /* @__PURE__ */ React.createElement("title", null, `${product.name} | \uB370\uBE0C\uC2A4\uD1A0\uC5B4`), /* @__PURE__ */ React.createElement("meta", { name: "description", content: product.description }), /* @__PURE__ */ React.createElement("meta", { property: "og:title", content: product.name }), /* @__PURE__ */ React.createElement("meta", { property: "og:image", content: product.image }), /* @__PURE__ */ React.createElement("link", { rel: "canonical", href: `https://devstore.example.com/products/${product.id}` }), /* @__PURE__ */ React.createElement("img", { src: product.image, alt: product.name, width: "320", height: "200" }), /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("strong", null, product.name), /* @__PURE__ */ React.createElement(StockBadge, { stock: product.stock })), /* @__PURE__ */ React.createElement("span", { className: "hint" }, product.description), /* @__PURE__ */ React.createElement("strong", { className: "mono" }, product.price.toLocaleString(), "\uC6D0")));
}
function readHead() {
  return [...document.head.children].map((node, index) => ({
    key: `${index}-${node.outerHTML}`,
    html: node.tagName === "TITLE" ? `<title>${node.textContent}</title>` : node.outerHTML,
    node
  }));
}
function HeadInspector() {
  const [items, setItems] = useState(readHead);
  const [staticNodes] = useState(() => new Set(document.head.children));
  useEffect(() => {
    const observer = new MutationObserver(() => setItems(readHead()));
    observer.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true });
    return () => observer.disconnect();
  }, []);
  const title = document.title;
  return /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "browser-tab" }, /* @__PURE__ */ React.createElement("span", { className: "favicon" }), /* @__PURE__ */ React.createElement("span", { className: "tab-title" }, title)), /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "\uC2E4\uC81C document.head"), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "MutationObserver\uB85C \uC2E4\uC2DC\uAC04 \uD45C\uC2DC")), /* @__PURE__ */ React.createElement("ul", { className: "head-list" }, items.map((item) => /* @__PURE__ */ React.createElement("li", { key: item.key, className: staticNodes.has(item.node) ? "static" : "dynamic" }, item.html))));
}
function App() {
  const [currentId, setCurrentId] = useState(PRODUCTS[0].id);
  const [isPending, startTransition] = useTransition();
  function open(product) {
    prefetch(product);
    startTransition(() => setCurrentId(product.id));
  }
  return /* @__PURE__ */ React.createElement(Shell, { title: "\uCEF4\uD3EC\uB10C\uD2B8 \uC548\uC5D0\uC11C <title>, <meta> \uB80C\uB354\uB9C1", badge: "Document Metadata \xB7 preload" }, /* @__PURE__ */ React.createElement("p", { className: "hint" }, "\uC0C1\uD488\uC744 \uBC14\uAFB8\uBA74 ", /* @__PURE__ */ React.createElement("code", null, "ProductPage"), "\uAC00 \uADF8\uB9B0 ", /* @__PURE__ */ React.createElement("code", null, "<title>"), ", ", /* @__PURE__ */ React.createElement("code", null, "<meta>"), "\uAC00 ", /* @__PURE__ */ React.createElement("b", null, "head\uB85C \uC62E\uACA8\uC9C4\uB2E4"), ". \uBC84\uD2BC\uC5D0 \uB9C8\uC6B0\uC2A4\uB97C \uC62C\uB9AC\uBA74 ", /* @__PURE__ */ React.createElement("code", null, "preload()"), "\uB85C \uC774\uBBF8\uC9C0\uB97C \uBBF8\uB9AC \uBC1B\uACE0, \uC0C1\uD488 \uB370\uC774\uD130 \uC694\uCCAD\uB3C4 \uBBF8\uB9AC \uC2DC\uC791\uD55C\uB2E4."), /* @__PURE__ */ React.createElement("div", { className: "row" }, PRODUCTS.map((product) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: product.id,
      type: "button",
      className: `btn sm ${currentId === product.id ? "primary" : ""}`,
      onMouseEnter: () => prefetch(product),
      onFocus: () => prefetch(product),
      onClick: () => open(product)
    },
    product.name
  )), isPending && /* @__PURE__ */ React.createElement("span", { className: "spinner dim" })), /* @__PURE__ */ React.createElement("div", { className: "grid-2" }, /* @__PURE__ */ React.createElement("div", { className: `card ${isPending ? "stale" : ""}` }, /* @__PURE__ */ React.createElement(Suspense, { fallback: /* @__PURE__ */ React.createElement("div", { className: "skeleton sk-image" }) }, /* @__PURE__ */ React.createElement(ProductPage, { id: currentId }))), /* @__PURE__ */ React.createElement(HeadInspector, null)), /* @__PURE__ */ React.createElement(ServerPanel, { server, showFail: false }));
}
mount(/* @__PURE__ */ React.createElement(App, null));
