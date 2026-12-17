import { icons } from "./icons.js";
export const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)],
  I = (n, c = "") =>
    '<svg aria-hidden="true" class="' +
    c +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    icons[n] +
    "</svg>";
export const E = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;"),
  B = (a, text, cls = "", pressed) =>
    '<button type="button" data-a="' +
    a +
    '" class="' +
    cls +
    '" ' +
    (pressed === undefined ? "" : 'aria-pressed="' + pressed + '"') +
    ">" +
    text +
    "</button>",
  icon = (a, n, label, on) =>
    '<button class="icon ' +
    n +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '" data-a="' +
    a +
    '" ' +
    (on === undefined ? "" : 'aria-pressed="' + on + '"') +
    ">" +
    I(n) +
    "</button>";
let toastTime;
export function toast(message) {
  clearTimeout(toastTime);
  $(".toast").textContent = message;
  toastTime = setTimeout(() => ($(".toast").textContent = ""), 2200);
}
export function openSheet() {
  return !!$(".pop:not(.exiting)");
}
let returnFocus;
export function sheet(title, html) {
  if (!openSheet()) returnFocus = document.activeElement;
  $("#app").inert = $("#nav").inert = true;
  $(".toast").textContent = "";
  $("#layer").innerHTML =
    '<div class="pop"><section role="dialog" aria-modal="true" aria-label="' +
    E(title) +
    '" class="sheet"><div class="line"><h2>' +
    E(title) +
    "</h2>" +
    icon(
      "dismiss",
      "x",
      document.documentElement.lang === "en" ? "Close" : "閉じる",
    ) +
    "</div>" +
    html +
    "</section></div>";
  ($(".sheet input,.sheet textarea") || $(".sheet button")).focus({
    preventScroll: true,
  });
}
export function close() {
  const pop = $(".pop:not(.exiting)");
  if (!pop) return;
  pop.inert = true;
  pop.classList.add("exiting");
  $("#app").inert = $("#nav").inert = false;
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) pop.remove();
  else setTimeout(() => pop.remove(), 140);
}
export function pageTop(title, action = "") {
  return (
    '<div class="bar"><h1 class="grow">' + title + "</h1>" + action + "</div>"
  );
}
export const area = (t, action = "", label = "すべて見る") =>
  '<div class="barTitle"><h2>' +
  t +
  "</h2>" +
  (action ? B(action, label + I("chevron-right")) : "") +
  "</div>";
export const empty = (text) => '<div class="empty">' + text + "</div>";
export const filters = (key, labels, num) =>
  '<div class="filters">' +
  labels.map((s, i) => B(key + ":" + i, s, "", num === i)).join("") +
  "</div>";
