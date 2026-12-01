import { React, ReactDOM } from "./vendor.js";
import { createFakeServer, ServerPanel, Shell, mount } from "./shared.js";
const { useState, useOptimistic, startTransition, useRef } = React;
const { useFormStatus } = ReactDOM;
const server = createFakeServer({ latency: 1500 });
const POST = {
  id: 7,
  author: "\uBC15\uC11C\uBC84",
  title: "React 19\uB85C \uC62C\uB9AC\uACE0 \uB098\uC11C \uC9C0\uC6B4 \uCF54\uB4DC\uB4E4",
  body: "isPending, error \uC0C1\uD0DC\uB97C \uC9C1\uC811 \uB9CC\uB4E4\uB358 \uCF54\uB4DC\uAC00 \uB300\uBD80\uBD84 \uC0AC\uB77C\uC84C\uB2E4. \uD2B9\uD788 \uD3FC \uCABD\uC774 \uB9CE\uC774 \uC904\uC5C8\uB2E4."
};
const INITIAL_COMMENTS = [
  { id: 1, author: "\uC774\uD6C5\uC2A4", text: "useActionState \uB355\uBD84\uC5D0 \uD3FC \uCF54\uB4DC\uAC00 \uBC18\uC73C\uB85C \uC904\uC5C8\uB124\uC694." },
  { id: 2, author: "\uCD5C\uCEF4\uD3EC", text: "forwardRef \uC9C0\uC6B0\uB294 \uC791\uC5C5\uB9CC \uD558\uB8E8 \uAC78\uB838\uC2B5\uB2C8\uB2E4." }
];
let commentSeq = 100;
const db = { likes: 128, liked: false };
function sendLike(liked) {
  return server.request("POST", `/api/posts/${POST.id}/like`, { body: { liked } }, () => {
    db.liked = liked;
    db.likes += liked ? 1 : -1;
    return { count: db.likes, liked: db.liked };
  });
}
function sendComment(text) {
  return server.request("POST", `/api/posts/${POST.id}/comments`, { body: { text } }, () => ({
    id: ++commentSeq,
    author: "\uB098",
    text
  }));
}
function LikeButton({ enabled, onError }) {
  const [like, setLike] = useState({ count: db.likes, liked: db.liked });
  const [optimisticLike, setOptimisticLike] = useOptimistic(like, (current, liked) => ({
    count: current.count + (liked ? 1 : -1),
    liked,
    sending: true
  }));
  const [busy, setBusy] = useState(false);
  const shown = enabled ? optimisticLike : like;
  function toggle() {
    const next = !shown.liked;
    if (!enabled) setBusy(true);
    startTransition(async () => {
      if (enabled) setOptimisticLike(next);
      try {
        const result = await sendLike(next);
        startTransition(() => setLike(result));
      } catch (error) {
        onError(`\uC88B\uC544\uC694 \uC2E4\uD328: ${error.message}`);
      } finally {
        setBusy(false);
      }
    });
  }
  return /* @__PURE__ */ React.createElement("button", { type: "button", className: `like ${shown.liked ? "on" : ""} ${shown.sending ? "sending" : ""}`, onClick: toggle, disabled: busy }, busy ? /* @__PURE__ */ React.createElement("span", { className: "spinner" }) : /* @__PURE__ */ React.createElement("span", { className: "heart" }, shown.liked ? "\u2665" : "\u2661"), /* @__PURE__ */ React.createElement("span", { className: "mono" }, shown.count), shown.sending && /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "\uBC18\uC601 \uC804"));
}
function CommentSubmit({ enabled }) {
  const { pending } = useFormStatus();
  return /* @__PURE__ */ React.createElement("button", { type: "submit", className: "btn primary", disabled: pending && !enabled }, pending && !enabled && /* @__PURE__ */ React.createElement("span", { className: "spinner" }), pending && !enabled ? "\uB4F1\uB85D \uC911" : "\uB4F1\uB85D");
}
function Comments({ enabled, onError }) {
  const [comments, setComments] = useState(INITIAL_COMMENTS);
  const [failed, setFailed] = useState([]);
  const [optimisticComments, addOptimisticComment] = useOptimistic(comments, (current, draft) => [
    ...current,
    { ...draft, sending: true }
  ]);
  const shown = enabled ? optimisticComments : comments;
  const formRef = useRef(null);
  async function submit(text) {
    if (enabled) addOptimisticComment({ id: `temp-${Date.now()}`, author: "\uB098", text });
    try {
      const saved = await sendComment(text);
      startTransition(() => setComments((prev) => [...prev, saved]));
    } catch (error) {
      setFailed((prev) => [...prev, { id: Date.now(), text }]);
      onError("\uB313\uAE00 \uB4F1\uB85D \uC2E4\uD328: \uD654\uBA74\uC774 \uC6D0\uB798 \uC0C1\uD0DC\uB85C \uB3CC\uC544\uAC14\uC2B5\uB2C8\uB2E4.");
    }
  }
  async function formAction(formData) {
    const text = String(formData.get("text") ?? "").trim();
    if (!text) return;
    if (enabled) formRef.current?.reset();
    await submit(text);
  }
  function retry(item) {
    setFailed((prev) => prev.filter((f) => f.id !== item.id));
    startTransition(() => submit(item.text));
  }
  return /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement("ul", { className: "comments" }, shown.map((comment) => /* @__PURE__ */ React.createElement("li", { key: comment.id, className: comment.sending ? "sending" : "" }, /* @__PURE__ */ React.createElement("span", { className: "author" }, comment.author), /* @__PURE__ */ React.createElement("span", null, comment.text), comment.sending && /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "\uC804\uC1A1 \uC911")))), failed.map((item) => /* @__PURE__ */ React.createElement("div", { key: item.id, className: "failed row" }, /* @__PURE__ */ React.createElement("span", { className: "tag err" }, "\uC2E4\uD328"), /* @__PURE__ */ React.createElement("span", { className: "spacer" }, item.text), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn sm", onClick: () => retry(item) }, "\uB2E4\uC2DC \uBCF4\uB0B4\uAE30"))), /* @__PURE__ */ React.createElement("form", { ref: formRef, action: formAction, className: "row" }, /* @__PURE__ */ React.createElement("input", { name: "text", className: "input comment-input", placeholder: "\uB313\uAE00\uC744 \uC785\uB825\uD558\uACE0 Enter", autoComplete: "off" }), /* @__PURE__ */ React.createElement(CommentSubmit, { enabled })));
}
function Toast({ message }) {
  if (!message) return null;
  return /* @__PURE__ */ React.createElement("div", { key: message.id, className: "toast" }, message.text);
}
function App() {
  const [enabled, setEnabled] = useState(true);
  const [toast, setToast] = useState(null);
  const onError = (text) => setToast({ id: Date.now(), text });
  return /* @__PURE__ */ React.createElement(Shell, { title: "\uC88B\uC544\uC694\uC640 \uB313\uAE00\uC744 \uBA3C\uC800 \uBCF4\uC5EC\uC8FC\uAE30", badge: "useOptimistic" }, /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("p", { className: "hint spacer" }, "\uC11C\uBC84 \uC751\uB2F5\uC744 \uAE30\uB2E4\uB9AC\uC9C0 \uC54A\uACE0 \uACB0\uACFC\uB97C \uBA3C\uC800 \uADF8\uB9B0\uB2E4. \uC11C\uBC84 \uD328\uB110\uC5D0\uC11C ", /* @__PURE__ */ React.createElement("b", null, "50% \uC2E4\uD328"), "\uB97C \uACE0\uB978 \uB4A4 \uB20C\uB7EC \uBCF4\uBA74, \uC2E4\uD328\uD55C \uC694\uCCAD\uC740 \uC790\uB3D9\uC73C\uB85C \uC6D0\uB798 \uD654\uBA74\uC73C\uB85C \uB3CC\uC544\uAC04\uB2E4."), /* @__PURE__ */ React.createElement("div", { className: "segmented" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: enabled ? "on" : "", onClick: () => setEnabled(true) }, "useOptimistic \uCF1C\uAE30"), /* @__PURE__ */ React.createElement("button", { type: "button", className: !enabled ? "on" : "", onClick: () => setEnabled(false) }, "\uB044\uAE30"))), /* @__PURE__ */ React.createElement("article", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, POST.title), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "by ", POST.author)), /* @__PURE__ */ React.createElement("p", { className: "hint" }, POST.body), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement(LikeButton, { enabled, onError })), /* @__PURE__ */ React.createElement(Comments, { enabled, onError }), /* @__PURE__ */ React.createElement(Toast, { message: toast })), /* @__PURE__ */ React.createElement(ServerPanel, { server }));
}
mount(/* @__PURE__ */ React.createElement(App, null));
