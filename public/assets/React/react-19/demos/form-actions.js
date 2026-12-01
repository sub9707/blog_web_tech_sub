import { React, ReactDOM } from "./vendor.js";
import { createFakeServer, ServerPanel, Shell, HttpError, mount } from "./shared.js";
const { useActionState } = React;
const { useFormStatus } = ReactDOM;
const server = createFakeServer({ latency: 1200 });
const TAKEN_NICKNAMES = ["admin", "react", "guest", "root"];
const db = {
  profile: { nickname: "frontend_kim", bio: "\uB9AC\uC561\uD2B8\uB97C \uC88B\uC544\uD558\uB294 \uAC1C\uBC1C\uC790", notify: true }
};
async function updateProfile(prevState, formData) {
  const values = {
    nickname: String(formData.get("nickname") ?? "").trim(),
    bio: String(formData.get("bio") ?? "").trim(),
    notify: formData.get("notify") === "on"
  };
  const fieldErrors = {};
  if (values.nickname.length < 2 || values.nickname.length > 12) {
    fieldErrors.nickname = "\uB2C9\uB124\uC784\uC740 2~12\uC790\uB85C \uC785\uB825\uD574\uC57C \uD569\uB2C8\uB2E4.";
  }
  if (values.bio.length > 40) {
    fieldErrors.bio = `\uC18C\uAC1C\uB294 40\uC790\uAE4C\uC9C0 \uC785\uB825\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4. (\uD604\uC7AC ${values.bio.length}\uC790)`;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { status: "invalid", fieldErrors, values, profile: prevState.profile, submitCount: prevState.submitCount + 1 };
  }
  try {
    const profile = await server.request("PATCH", "/api/me/profile", { body: values }, () => {
      if (TAKEN_NICKNAMES.includes(values.nickname.toLowerCase())) {
        throw new HttpError(409, "\uC774\uBBF8 \uC0AC\uC6A9 \uC911\uC778 \uB2C9\uB124\uC784");
      }
      db.profile = values;
      return db.profile;
    });
    return {
      status: "success",
      message: "\uD504\uB85C\uD544\uC774 \uC800\uC7A5\uB418\uC5C8\uC2B5\uB2C8\uB2E4.",
      profile,
      values: profile,
      submitCount: prevState.submitCount + 1
    };
  } catch (error) {
    if (error instanceof HttpError && error.status === 409) {
      return {
        status: "invalid",
        fieldErrors: { nickname: `'${values.nickname}'\uC740(\uB294) \uC774\uBBF8 \uC0AC\uC6A9 \uC911\uC778 \uB2C9\uB124\uC784\uC785\uB2C8\uB2E4.` },
        values,
        profile: prevState.profile,
        submitCount: prevState.submitCount + 1
      };
    }
    return { status: "error", message: error.message, values, profile: prevState.profile, submitCount: prevState.submitCount + 1 };
  }
}
const initialState = {
  status: "idle",
  profile: db.profile,
  values: db.profile,
  submitCount: 0
};
function SubmitButton() {
  const { pending, data } = useFormStatus();
  return /* @__PURE__ */ React.createElement("button", { type: "submit", className: "btn primary", disabled: pending }, pending && /* @__PURE__ */ React.createElement("span", { className: "spinner" }), pending ? `'${data.get("nickname")}' \uC800\uC7A5 \uC911` : "\uC800\uC7A5\uD558\uAE30");
}
function FormStatusBadge() {
  const { pending, method } = useFormStatus();
  return pending ? /* @__PURE__ */ React.createElement("span", { className: "tag new" }, "useFormStatus \xB7 pending (", method, ")") : /* @__PURE__ */ React.createElement("span", { className: "tag" }, "\uB300\uAE30");
}
function StateInspector({ state, isPending }) {
  const view = { isPending, ...state };
  delete view.profile;
  return /* @__PURE__ */ React.createElement("pre", { className: "inspector" }, Object.entries(view).map(([key, value]) => /* @__PURE__ */ React.createElement("div", { key }, /* @__PURE__ */ React.createElement("span", { className: "k" }, key), ": ", formatValue(value))));
}
function formatValue(value) {
  if (typeof value === "string") return /* @__PURE__ */ React.createElement("span", { className: "s" }, '"', value, '"');
  if (typeof value === "number" || typeof value === "boolean") return /* @__PURE__ */ React.createElement("span", { className: "n" }, String(value));
  return JSON.stringify(value);
}
function ProfileForm() {
  const [state, formAction, isPending] = useActionState(updateProfile, initialState);
  const { fieldErrors = {}, values } = state;
  return /* @__PURE__ */ React.createElement("div", { className: "grid-2" }, /* @__PURE__ */ React.createElement("form", { action: formAction, className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "\uD504\uB85C\uD544 \uC218\uC815"), /* @__PURE__ */ React.createElement(FormStatusBadge, null)), /* @__PURE__ */ React.createElement("div", { className: "field" }, /* @__PURE__ */ React.createElement("label", { htmlFor: "nickname" }, "\uB2C9\uB124\uC784"), /* @__PURE__ */ React.createElement(
    "input",
    {
      id: "nickname",
      name: "nickname",
      className: `input ${fieldErrors.nickname ? "invalid" : ""}`,
      defaultValue: values.nickname,
      placeholder: "admin, react \uB294 \uC774\uBBF8 \uC0AC\uC6A9 \uC911"
    }
  ), fieldErrors.nickname && /* @__PURE__ */ React.createElement("span", { className: "error-text" }, fieldErrors.nickname)), /* @__PURE__ */ React.createElement("div", { className: "field" }, /* @__PURE__ */ React.createElement("label", { htmlFor: "bio" }, "\uD55C \uC904 \uC18C\uAC1C"), /* @__PURE__ */ React.createElement("textarea", { id: "bio", name: "bio", className: `textarea ${fieldErrors.bio ? "invalid" : ""}`, defaultValue: values.bio }), fieldErrors.bio && /* @__PURE__ */ React.createElement("span", { className: "error-text" }, fieldErrors.bio)), /* @__PURE__ */ React.createElement("label", { className: "row hint" }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", name: "notify", defaultChecked: values.notify }), "\uC774\uBCA4\uD2B8 \uC54C\uB9BC \uBC1B\uAE30"), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement(SubmitButton, null), /* @__PURE__ */ React.createElement("span", { className: "spacer" }), state.status === "success" && /* @__PURE__ */ React.createElement("span", { className: "ok-text" }, state.message), state.status === "error" && /* @__PURE__ */ React.createElement("span", { className: "error-text" }, state.message))), /* @__PURE__ */ React.createElement("div", { className: "stack" }, /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "\uC11C\uBC84\uC5D0 \uC800\uC7A5\uB41C \uD504\uB85C\uD544"), /* @__PURE__ */ React.createElement("span", { className: "card-sub" }, "GET /api/me")), /* @__PURE__ */ React.createElement("div", { key: state.profile.nickname + state.submitCount, className: "stack flash" }, /* @__PURE__ */ React.createElement("strong", null, "@", state.profile.nickname), /* @__PURE__ */ React.createElement("span", { className: "hint" }, state.profile.bio || "\uC18C\uAC1C \uC5C6\uC74C"), /* @__PURE__ */ React.createElement("span", { className: "tag" }, state.profile.notify ? "\uC54C\uB9BC \uC218\uC2E0" : "\uC54C\uB9BC \uAC70\uBD80"))), /* @__PURE__ */ React.createElement("div", { className: "card" }, /* @__PURE__ */ React.createElement("div", { className: "card-head" }, /* @__PURE__ */ React.createElement("span", { className: "card-title" }, "useActionState \uBC18\uD658\uAC12")), /* @__PURE__ */ React.createElement(StateInspector, { state, isPending }))));
}
function App() {
  return /* @__PURE__ */ React.createElement(Shell, { title: "useActionState + useFormStatus", badge: "React 19 \xB7 form action" }, /* @__PURE__ */ React.createElement("p", { className: "hint" }, "\uB2C9\uB124\uC784\uC5D0 ", /* @__PURE__ */ React.createElement("code", null, "admin"), "\uC744 \uB123\uC73C\uBA74 \uC11C\uBC84\uAC00 ", /* @__PURE__ */ React.createElement("b", null, "409"), "\uB97C \uB3CC\uB824\uC8FC\uACE0, \uC11C\uBC84 \uD328\uB110\uC5D0\uC11C ", /* @__PURE__ */ React.createElement("b", null, "\uD56D\uC0C1 \uC2E4\uD328"), "\uB97C \uACE0\uB974\uBA74 ", /* @__PURE__ */ React.createElement("b", null, "500"), "\uC744 \uD749\uB0B4 \uB0B8\uB2E4. \uC81C\uCD9C \uBC84\uD2BC\uC740 props \uC5C6\uC774 ", /* @__PURE__ */ React.createElement("code", null, "useFormStatus"), "\uB85C \uD3FC \uC0C1\uD0DC\uB97C \uC77D\uB294\uB2E4."), /* @__PURE__ */ React.createElement(ProfileForm, null), /* @__PURE__ */ React.createElement(ServerPanel, { server }));
}
mount(/* @__PURE__ */ React.createElement(App, null));
