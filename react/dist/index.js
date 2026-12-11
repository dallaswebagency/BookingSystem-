"use client";
import { jsx } from "react/jsx-runtime";
import { useEffect, useRef } from "react";
const loading = /* @__PURE__ */ new Map();
function loadWidget(appUrl) {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.CleanBook) return Promise.resolve();
  const src = `${appUrl.replace(/\/$/, "")}/widget.js`;
  if (!loading.has(src)) {
    loading.set(src, new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loading.delete(src);
        reject(new Error(`CleanBook: could not load ${src}`));
      };
      document.head.appendChild(s);
    }));
  }
  return loading.get(src);
}
function CleanBook({ company, appUrl, className, onBookingCompleted, onStep }) {
  const ref = useRef(null);
  const handlers = useRef({ onBookingCompleted, onStep });
  handlers.current = { onBookingCompleted, onStep };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    loadWidget(appUrl).then(() => {
      if (!cancelled && window.CleanBook) window.CleanBook.mount(el, { company, api: appUrl });
    }).catch((e) => console.error(e));
    const done = (e) => handlers.current.onBookingCompleted?.(e.detail);
    const step = (e) => handlers.current.onStep?.(e.detail);
    el.addEventListener("cleanbook:booking_completed", done);
    el.addEventListener("cleanbook:step", step);
    return () => {
      cancelled = true;
      el.removeEventListener("cleanbook:booking_completed", done);
      el.removeEventListener("cleanbook:step", step);
    };
  }, [company, appUrl]);
  return /* @__PURE__ */ jsx("div", { ref, className, "data-company": company }, `${appUrl}|${company}`);
}
var index_default = CleanBook;
export {
  CleanBook,
  index_default as default
};
