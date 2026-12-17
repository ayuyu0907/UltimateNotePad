import {
  $,
  $$,
  I,
  E,
  B,
  icon,
  toast,
  openSheet,
  sheet,
  close,
  pageTop,
  area,
  empty,
  filters,
} from "./view.js";
import { renderMarkdown, formatSelection } from "./markdown.js";

const app = $("#app"),
  nav = $("#nav"),
  pending = new Map();
let changes = 0,
  seq = 0,
  account = null,
  scope = "",
  page = "login",
  current = null,
  back = "notes",
  preview = false,
  search = "",
  filter = 0,
  taskFilter = 0;
let notes = [],
  jobs = [],
  events = [],
  offline = false,
  loading = false,
  queuedSync = 0,
  writing = 0,
  epoch = 0,
  calendarRequest = 0;
let mode = localStorage.mode || "system",
  en = localStorage.lang === "en",
  auto = localStorage.auto !== "no";
const L = (ja, eng) => (en ? eng : ja);
const JST = "Asia/Tokyo";
const dayInJapan = new Intl.DateTimeFormat("sv-SE", { timeZone: JST });
const today = () => dayInJapan.format(new Date()),
  monthOf = (d) => d.slice(0, 7);
let day = today(),
  month = monthOf(day),
  agenda = [];
const note = () => current;
const dirty = () => notes.filter((n) => n.dirty);
const system = matchMedia("(prefers-color-scheme:dark)");
function theme() {
  const night = mode === "dark" || (mode === "system" && system.matches);
  $("#screen").classList.toggle("dark", night);
  Device.theme(night);
  document.documentElement.lang = en ? "en" : "ja";
}
system.addEventListener("change", theme);
window.reply = (id, chunk, last) => {
  const job = pending.get(id);
  if (!job) return;
  job.text += chunk;
  if (last) {
    pending.delete(id);
    try {
      job.done(JSON.parse(job.text));
    } catch {
      job.done({ error: "response" });
    }
  }
};
function message(code) {
  const texts = {
    invalid_credentials: [
      "ユーザー名かパスワードが違います",
      "Invalid username or password",
    ],
    host: [
      "HTTPSの接続先を入力してください",
      "Enter your HTTPS server address",
    ],
    tls: [
      "サーバーの証明書を確認できません",
      "Cannot verify the server certificate",
    ],
    invalid: ["入力内容を確認してください", "Check your input"],
    redirect: [
      "APIに直接接続できるHTTPSのURLを指定してください",
      "Use a direct HTTPS API server",
    ],
    size: ["データが大きすぎます", "Data too large"],
    rate_limit: [
      "しばらくしてから再試行してください",
      "Please try again later",
    ],
    response: ["サーバーの応答を確認してください", "Invalid server response"],
    server: ["サーバーでエラーが発生しました", "Server error"],
    network: [
      "通信できません。接続を確認してください",
      "Check your connection",
    ],
  };
  return L(...(texts[code] || texts.network));
}
async function api(path, form) {
  const token = epoch;
  const data = await new Promise((done) => {
    const id = ++seq;
    pending.set(id, { done, text: "" });
    Device.request(
      id,
      path,
      form
        ? JSON.stringify(
            Object.fromEntries(
              Object.entries(form).map(([k, v]) => [k, String(v)]),
            ),
          )
        : "",
    );
  });
  if (token !== epoch) throw Error("expired");
  if (data.ok) {
    offline = false;
    return data;
  }
  if (["auth_required", "csrf"].includes(data.error)) {
    expire();
    throw Error("expired");
  }
  if (data.error === "network") offline = true;
  throw Error(data.error || "response");
}
function persist() {
  if (!scope) return;
  try {
    const drafts = dirty().map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      folder: n.folder,
      time: n.time,
      rev: n.rev,
      star: n.star,
      pin: n.pin,
      dirty: true,
      uncertain: n.uncertain || !!(n.sending && n.id < 0),
    }));
    if (drafts.length) localStorage.setItem(scope, JSON.stringify(drafts));
    else localStorage.removeItem(scope);
    return true;
  } catch {
    toast(
      L(
        "下書きの保存容量が不足しています。本文をコピーしてください",
        "Local storage full. Copy the text before leaving.",
      ),
    );
    return false;
  }
}
function expire() {
  persist();
  epoch++;
  account = null;
  scope = "";
  notes = [];
  jobs = [];
  events = [];
  agenda = [];
  scratch = "";
  calc = "";
  operand = null;
  op = "";
  search = "";
  current = null;
  taskFilter = filter = 0;
  loading = false;
  queuedSync = 0;
  close();
  loginView(L("もう一度ログインしてください", "Please sign in again"));
}
function loginView(error = "") {
  page = "login";
  nav.hidden = true;
  nav.innerHTML = "";
  app.innerHTML =
    '<form id="login" class="login"><div class="hero"><h1>UltimateNotePad</h1><p>' +
    L("ワークスペースにログイン", "Sign in to your workspace") +
    "</p></div>" +
    '<label class="inputLabel" for="host">' +
    L("接続先サーバー", "Server URL") +
    '</label><input id="host" type="url" required autocomplete="url" placeholder="https://notes.example.com" value="' +
    E(localStorage.host || "") +
    '">' +
    '<label class="inputLabel" for="user">' +
    L("ユーザー名", "Username") +
    '</label><input id="user" required autocapitalize="none" autocomplete="username" maxlength="40">' +
    '<label class="inputLabel" for="pass">' +
    L("パスワード", "Password") +
    '</label><input type="password" id="pass" required autocomplete="current-password">' +
    '<div role="alert" id="authError">' +
    E(error) +
    '</div><button class="primary block" type="submit">' +
    L("ログイン", "Sign in") +
    "</button>" +
    B("lang", en ? "日本語" : "English", "block") +
    "</form>";
  $("#login").onsubmit = async (e) => {
    e.preventDefault();
    const form = $("#login");
    if (form.inert) return;
    const data = {
      host: $("#host").value,
      username: $("#user").value,
      password: $("#pass").value,
    };
    $("#pass").value = "";
    $("#authError").textContent = L("接続中…", "Connecting…");
    form.inert = true;
    try {
      const user = await api("login", data);
      account = user;
      localStorage.host = user.host;
      scope = "drafts:" + user.host + "/" + user.username;
      notes = JSON.parse(localStorage.getItem(scope) || "[]");
      day = today();
      month = monthOf(day);
      page = "home";
      render();
      await refresh();
    } catch (err) {
      if ($("#authError")) $("#authError").textContent = message(err.message);
    } finally {
      form.inert = false;
    }
  };
}
function status() {
  const n = current,
    el = $("#state");
  if (el && n) {
    el.classList.toggle("error", !!(n.issue || n.conflict || n.uncertain));
    el.textContent = n.conflict
      ? L("競合あり", "Conflict")
      : n.uncertain
        ? L("要確認", "Review")
        : n.sending
          ? L("保存中", "Saving")
          : n.issue
            ? L("再試行", "Retry")
            : n.dirty
              ? L("未保存", "Unsaved")
              : L("保存済み", "Saved");
  }
}
function conflict(n) {
  const other = n.conflict;
  sheet(
    L("変更を確認", "Review changes"),
    "<p>" +
      L(
        "自動上書きは停止しました。端末の編集をコピーに残せます。",
        "Automatic save paused. Keep your edits as a copy.",
      ) +
      "</p><strong>" +
      L("この端末", "This device") +
      '</strong><div class="hint wrap">' +
      E(n.body.slice(0, 280)) +
      '</div><strong>Web</strong><div class="hint wrap">' +
      E(
        other.body == null
          ? L("元のメモが見つかりません", "Original unavailable")
          : other.body.slice(0, 280),
      ) +
      "</div>" +
      B("copy", L("コピーを作成", "Save a copy"), "primary block") +
      B("dismiss", L("後で確認", "Later"), "block"),
  );
}
function draftId() {
  return -(Date.now() + Math.floor(Math.random() * 1000));
}
async function save(n, manual = false) {
  if (!account || !n || !n.dirty) return;
  if (n.sending) {
    n.repeat = true;
    return;
  }
  if (n.conflict) {
    if (page === "edit" && n === current) conflict(n);
    return;
  }
  if (n.uncertain) {
    if (manual)
      sheet(
        L("新規保存の結果が不明です", "Creation unconfirmed"),
        "<p>" +
          L(
            "重複を避けるためWeb版の一覧を先に確認してください。",
            "Check the web list first to avoid a duplicate.",
          ) +
          "</p>" +
          B("resend", L("新規として再送", "Send as new"), "block primary") +
          B("dismiss", L("閉じる", "Close"), "block"),
      );
    return;
  }
  if (!n.title.trim()) {
    if (manual) toast(L("タイトルを入力してください", "Enter a title"));
    return;
  }
  clearTimeout(n.timer);
  changes++;
  n.sending = true;
  n.repeat = false;
  n.issue = false;
  status();
  persist();
  const title = n.title,
    body = n.body,
    create = n.id < 0;
  try {
    const r = await api(create ? "/notes" : "/notes/" + n.id, {
      title,
      content: body,
      ...(create ? {} : { if_revision: n.rev }),
    });
    n.id = r.id;
    n.rev = r.revision;
    n.time = r.updated_at;
    n.dirty = n.title !== title || n.body !== body;
    if (!n.dirty) n.title = r.title;
  } catch (e) {
    if (e.message === "expired") return;
    n.issue = true;
    if (create && ["network", "server", "response"].includes(e.message))
      n.uncertain = true;
    if (["conflict", "not_found"].includes(e.message)) {
      let other = {};
      if (e.message === "conflict") {
        try {
          const r = await api("/notes/" + n.id);
          other = {
            body: r.note.content,
            title: r.note.title,
            rev: r.revision,
            time: r.note.updated_at,
          };
        } catch {
          if (!account) return;
        }
      }
      n.conflict = other;
      if (page === "edit" && current === n) conflict(n);
    } else toast(message(e.message));
  } finally {
    changes++;
    n.sending = false;
    persist();
    status();
    if (
      n.dirty &&
      !n.issue &&
      (auto || n.repeat) &&
      account &&
      notes.includes(n)
    )
      queue(n);
    if (account && page !== "edit") render(true);
  }
}
function queue(n) {
  clearTimeout(n.timer);
  n.timer = setTimeout(() => {
    if (notes.includes(n)) save(n);
  }, 1000);
}
function changed(composing = false) {
  const n = current;
  if (!n || !$("#body")) return;
  n.title = $("#title").value;
  n.body = $("#body").value;
  n.dirty = true;
  n.issue = false;
  notes = [n, ...notes.filter((x) => x !== n)];
  status();
  persist();
  clearTimeout(n.timer);
  if (!composing && auto && !n.conflict && !n.uncertain) queue(n);
}
function mapNote(n, folders) {
  return {
    id: n.id,
    title: n.title,
    body: n.content,
    time: n.updated_at,
    rev: n.revision,
    folder: folders.find((f) => f.id === n.folder_id)?.name || "",
    star: !!n.is_favorite,
    pin: !!n.is_pinned,
  };
}
// Coalesce navigation and pull requests, keeping an explicit retry intact.
function drainSync() {
  if (queuedSync && account && !loading && !writing) {
    const explicit = queuedSync === 2;
    queuedSync = 0;
    void refresh(explicit);
  }
}
async function refresh(explicit = false) {
  if (!account) return;
  if (loading || writing) {
    queuedSync = Math.max(queuedSync, explicit ? 2 : 1);
    return;
  }
  const generation = epoch;
  loading = true;
  const first = !notes.length;
  if (first && page === "home") render();
  try {
    for (const n of dirty())
      if ((auto || explicit) && !n.uncertain && !n.conflict && !n.sending)
        await save(n);
    if (generation !== epoch) return;
    const version = changes;
    const fresh = new Map();
    for (let index = 1; ; index++) {
      const data = await api("/workspace?page=" + index);
      for (const item of data.notes)
        fresh.set(item.id, mapNote(item, data.folders));
      if (index >= data.pages) break;
    }
    const tasks = await api("/tasks"),
      d = today(),
      requested = month;
    const todayEvents = await api("/calendar?month=" + monthOf(d));
    const cal =
      requested === monthOf(d)
        ? todayEvents
        : await api("/calendar?month=" + requested);
    if (generation !== epoch) return;
    if (writing || version !== changes) {
      queuedSync = Math.max(queuedSync, 1);
      return;
    }
    const keep = notes.filter(
      (n) => n.dirty || n.sending || (page === "edit" && current === n),
    );
    for (const n of keep) fresh.delete(n.id);
    notes = [...keep, ...fresh.values()];
    if (page !== "edit")
      current = notes.find((n) => n.id === current?.id) || null;
    jobs = tasks.items.map((t) => ({ ...t, done: !!t.completed }));
    agenda = todayEvents.events;
    if (month === requested) events = cal.events;
    if (explicit)
      toast(
        dirty().length
          ? L("確認が必要な下書きがあります", "Check pending drafts")
          : L("同期しました", "Synced"),
      );
  } catch (e) {
    if (e.message !== "expired") {
      offline = true;
      toast(message(e.message));
    }
  } finally {
    if (generation === epoch) {
      loading = false;
      if (page !== "edit" && !openSheet()) render(true);
      else status();
      drainSync();
    }
  }
}
// Keep an open home screen in step with Japan midnight, even on foreign devices.
let lastHomeDate = today();
setInterval(() => {
  if (account && page === "home" && !openSheet() && today() !== lastHomeDate) {
    lastHomeDate = today();
    refresh();
  }
}, 30000);
let lastResume = 0;
window.resumeApp = () => {
  if (Date.now() - lastResume > 5000 && page !== "edit" && !openSheet())
    refresh();
  lastResume = Date.now();
};
window.pauseApp = () => {
  persist();
};
window.addEventListener("online", () => {
  if (account) refresh();
});
function fmt(n) {
  if (!n.time) return L("下書き", "Draft");
  // The server returns unzoned Japanese wall times. Respect explicit offsets too.
  const timestamp = n.time.replace(" ", "T");
  const d = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(timestamp)
    ? timestamp : timestamp + "+09:00");
  if (isNaN(+d)) return "";
  const options = dayInJapan.format(d) === today()
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric" };
  return d.toLocaleString(en ? "en-US" : "ja-JP", { ...options, timeZone: JST });
}
const taskRow = (t) =>
  '<div class="todo ' +
  (t.done ? "done" : "") +
  '">' +
  B(
    "done:" + jobs.indexOf(t),
    '<span role="img" aria-label="' +
      L("完了を切り替え", "Toggle completion") +
      '" class="box">' +
      (t.done ? I("check") : "") +
      "</span>",
    "",
    !!t.done,
  ) +
  B(
    "task:" + jobs.indexOf(t),
    '<span class="clip">' + E(t.title) + "</span>" +
      (t.description?.trim()
        ? '<span class="task-description clip">' + E(t.description.trim()) + "</span>"
        : ""),
    "grow",
  ) +
  '<small class="' +
  (t.due_date === today() ? "today" : "") +
  '">' +
  (t.due_date === today() ? L("今日", "Today") : E(t.due_date || "")) +
  "</small></div>";
const eventRow = (t) =>
  B(
    "event:" + t.id,
    "<time>" +
      E(t.event_time || L("終日", "All day")) +
      '</time><span class="clip grow">' +
      E(t.title) +
      "</span>",
    "event",
  );
function row(n, active = false) {
  const label = n.conflict
    ? L("競合あり", "Conflict")
    : n.dirty
      ? L("未送信", "Pending")
      : fmt(n);
  return (
    '<div class="row ' +
    (active ? "active" : "") +
    '">' +
    B(
      "note:" + n.id,
      '<span class="tile">' +
        I(n.pin ? "pin" : "file-text") +
        '</span><span class="grow"><strong class="clip">' +
        E(n.title || L("無題", "Untitled")) +
        "</strong><small>" +
        I("folder") +
        E(n.folder || L("未分類", "Unfiled")) +
        " · " +
        E(label) +
        "</small></span>",
      "open grow",
    ) +
    (n.id > 0
      ? icon("star:" + n.id, "star", L("お気に入り", "Favorite"), n.star)
      : "") +
    "</div>"
  );
}
function home() {
  lastHomeDate = today();
  const d = new Date(),
    language = en ? "en-US" : "ja-JP",
    all = L("すべて見る", "See all");
  const title = d.toLocaleDateString(language, {
    timeZone: JST,
    month: "long",
    day: "numeric",
  });
  const sub =
    d.toLocaleDateString(language, { weekday: "long", timeZone: JST }) +
    "　" +
    dayInJapan.format(d).slice(0, 4) +
    (en ? "" : "年");
  const recent = [...notes].sort(
    (a, b) =>
      Number(!!b.dirty) - Number(!!a.dirty) ||
      (b.time || "").localeCompare(a.time || ""),
  );
  return (
    '<div class="bar"><b class="appname grow">UltimateNotePad</b>' +
    icon("search", "search", L("メモを検索", "Search")) +
    B(
      "account",
      '<span class="avatar">' +
        E(account.username[0].toUpperCase()) +
        "</span>",
      "icon",
    ) +
    '</div><div class="scroll overview"><div class="hero"><div><h1>' +
    title +
    "</h1><p>" +
    sub +
    "</p></div>" +
    B("new", I("plus") + L("新しいメモ", "New note"), "primary") +
    "</div>" +
    area(L("最近のメモ", "Recent notes"), "notes", all) +
    (recent
      .slice(0, 3)
      .map((n) => row(n))
      .join("") ||
      empty(
        loading
          ? L("同期中…", "Syncing…")
          : L("最初のメモを書きましょう", "Write your first note"),
      )) +
    area(L("今日のタスク", "Today’s tasks"), "tasks", all) +
    (jobs
      .filter((t) => t.due_date === today())
      .map(taskRow)
      .join("") || empty(L("今日のタスクはありません", "No tasks today"))) +
    area(L("今日の予定", "Today’s events"), "today", all) +
    (agenda
      .filter((t) => t.event_date === today())
      .map(eventRow)
      .join("") || empty(L("今日の予定はありません", "No events today"))) +
    "</div>"
  );
}
function list() {
  let rows = notes.filter(
    (n) =>
      (n.title + " " + n.body).toLowerCase().includes(search.toLowerCase()) &&
      (!filter || (filter === 1 && n.star) || (filter === 2 && n.dirty)),
  );
  return (
    rows.map((n) => row(n, n === current)).join("") ||
    empty(L("一致するメモがありません", "No matching notes")) +
      B("clear", L("絞り込みを解除", "Clear filters"), "block outline")
  );
}
function library() {
  return (
    pageTop(
      L("メモ", "Notes"),
      icon("sync", "refresh-cw", L("同期", "Sync")) +
        icon("new", "plus", L("新しいメモ", "New note")),
    ) +
    '<div class="field"><div class="searchbox">' +
    I("search") +
    '<input type="search" id="search" placeholder="' +
    L("メモを検索", "Search notes") +
    '" value="' +
    E(search) +
    '"></div>' +
    filters(
      "filter",
      en ? ["All", "Favorites", "Pending"] : ["すべて", "お気に入り", "未送信"],
      filter,
    ) +
    '</div><div class="scroll" id="rows">' +
    list() +
    "</div>"
  );
}
function edit() {
  const n = note();
  return (
    '<div class="flex editBar">' +
    icon("back", "arrow-left", L("戻る", "Back")) +
    '<button data-a="save" class="grow" id="state"></button>' +
    (n.id > 0
      ? icon("star:" + n.id, "star", L("お気に入り", "Favorite"), !!n.star)
      : "") +
    (preview
      ? B("preview", I("pen-line") + L("編集", "Edit"), "primary")
      : icon("preview", "eye", L("プレビュー", "Preview")) +
        B("save", L("保存", "Save"), "primary")) +
    icon("noteMenu", "ellipsis-vertical", L("整理", "Organize")) +
    '</div><div class="editor">' +
    (preview
      ? '<h2 class="clip">' + E(n.title || L("無題", "Untitled")) + "</h2>"
      : '<input maxlength="300" id="title" aria-label="' +
        L("タイトル", "Title") +
        '" placeholder="' +
        L("タイトル", "Title") +
        '" value="' +
        E(n.title) +
        '">') +
    "<small>" +
    E(n.folder || L("未分類", "Unfiled")) +
    "　·　" +
    E(fmt(n)) +
    "</small>" +
    (preview
      ? '<div class="md"></div>'
      : '<textarea id="body" placeholder="' +
        L("ここから書き始める…", "Start writing…") +
        '" aria-label="' +
        L("本文", "Body") +
        '">' +
        "</textarea>") +
    "</div>" +
    (preview
      ? ""
      : '<div class="toolbar">' +
        ["bold", "italic", "heading-2", "list", "list-checks", "quote", "code"]
          .map((n, i) =>
            icon(
              "format:" + i,
              n,
              (en
                ? [
                    "Bold",
                    "Italic",
                    "Heading",
                    "List",
                    "Checklist",
                    "Quote",
                    "Code",
                  ]
                : [
                    "太文字",
                    "斜体",
                    "見出し",
                    "リスト",
                    "チェックリスト",
                    "引用",
                    "コード",
                  ])[i],
            ),
          )
          .join("") +
        "</div>")
  );
}
function tasks() {
  const items = jobs.filter(
    (j) => !taskFilter || j.done === (taskFilter === 2),
  );
  return (
    pageTop(
      L("タスク", "Tasks"),
      icon("sync", "refresh-cw", L("同期", "Sync")) +
        icon("task:-1", "plus", L("追加", "Add")),
    ) +
    '<div class="field"><small>' +
    jobs.filter((j) => j.done).length +
    " / " +
    jobs.length +
    L(" 件完了", " completed") +
    "</small>" +
    filters(
      "tf",
      en ? ["All", "Open", "Done"] : ["すべて", "未完了", "完了"],
      taskFilter,
    ) +
    '</div><div class="scroll">' +
    (items.map(taskRow).join("") ||
      empty(L("該当するタスクがありません", "No tasks"))) +
    B("task:-1", I("plus") + L("タスクを追加", "Add task"), "block") +
    "</div>"
  );
}
function calendar() {
  const first = new Date(month + "-01T00:00:00Z"),
    end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const fmtDay = (i) => month + "-" + String(i + 1).padStart(2, "0");
  return (
    pageTop(
      first.toLocaleDateString(en ? "en-US" : "ja-JP", {
        timeZone: JST,
        month: "long",
        year: "numeric",
      }),
      icon("prev", "chevron-left", L("前の月", "Previous month")) +
        icon("next", "chevron-right", L("次の月", "Next month")) +
        icon("today", "calendar-days", L("今日", "Today")),
    ) +
    '<div class="scroll"><div class="month">' +
    [...(en ? "SMTWTFS" : "日月火水木金土")]
      .map((s) => "<small>" + s + "</small>")
      .join("") +
    "<span></span>".repeat(first.getUTCDay()) +
    Array.from({ length: end }, (_, i) => {
      const key = fmtDay(i);
      return B(
        "day:" + key,
        i + 1,
        (events.some((t) => t.event_date === key) ||
        jobs.some((t) => t.due_date === key)
          ? "has "
          : "") + (key === today() ? "today" : ""),
        key === day,
      );
    }).join("") +
    "</div>" +
    area(day, "event:-1", L("予定を追加", "Add event")) +
    (events
      .filter((t) => t.event_date === day)
      .map(eventRow)
      .join("") +
      jobs
        .filter((t) => t.due_date === day)
        .map(taskRow)
        .join("") || empty(L("予定はありません", "No events"))) +
    "</div>"
  );
}
async function changeMonth(target) {
  const req = ++calendarRequest;
  day = target;
  month = monthOf(day);
  events = month === monthOf(today()) ? agenda : [];
  go("calendar");
  const data = await api("/calendar?month=" + month);
  if (req !== calendarRequest) return;
  events = data.events;
  if (month === monthOf(today())) agenda = events;
  if (page === "calendar") render();
}
function menu(a, i, label) {
  return B(a, I(i) + label + I("chevron-right"), "menu");
}
function other() {
  if (page === "tools")
    return (
      pageTop(L("便利ツール", "Tools")) +
      '<div class="scroll"><div class="tools">' +
      [
        ["calculator", L("電卓", "Calculator")],
        ["type", L("文字数", "Character count")],
        ["file-text", L("一時メモ", "Scratchpad")],
        ["code", L("Discord 書式", "Discord")],
      ]
        .map(([i, l], k) => B("utility:" + k, I(i) + l))
        .join("") +
      "</div></div>"
    );
  if (page === "account")
    return (
      pageTop(L("アカウント", "Account")) +
      '<div class="scroll"><div class="flex"><span class="avatar">' +
      E(account.username[0].toUpperCase()) +
      "</span><strong>" +
      E(account.username) +
      '</strong></div><div class="hint wrap">' +
      E(account.host) +
      "</div>" +
      menu("settings", "settings", L("設定", "Settings")) +
      menu("sync", "refresh-cw", L("今すぐ同期", "Sync now")) +
      menu("logout", "log-out", L("ログアウト", "Log out")) +
      "</div>"
    );
  if (page === "settings")
    return (
      pageTop(L("設定", "Settings")) +
      '<div class="scroll">' +
      area(L("外観", "Appearance")) +
      '<div class="seg">' +
      ["system", "light", "dark"]
        .map((v, i) =>
          B(
            "mode:" + v,
            (en
              ? ["System", "Light", "Dark"]
              : ["システム", "ライト", "ダーク"])[i],
            "",
            mode === v,
          ),
        )
        .join("") +
      "</div>" +
      menu("lang", "languages", en ? "Language　English" : "言語　日本語") +
      area(L("編集", "Editor")) +
      menu(
        "auto",
        "timer",
        L("自動保存", "Auto-save") + "　" + (auto ? "ON" : "OFF"),
      ) +
      "<small>" +
      L(
        "入力が止まって約1秒後に保存します。",
        "Saves one second after typing stops.",
      ) +
      "</small>" +
      area(L("データ", "Data")) +
      menu("account", "user-round", L("アカウント", "Account")) +
      menu("sync", "refresh-cw", L("今すぐ同期", "Sync now")) +
      menu("releases", "download", L("リリースを開く", "View releases")) +
      '<p class="hint">UltimateNotePad 0.2.0<br>' +
      L(
        "未送信のメモは端末に下書きとして残ります。",
        "Pending notes are stored on this device.",
      ) +
      "</p></div>"
    );
  return (
    pageTop(L("その他", "More")) +
    '<div class="scroll">' +
    menu("tools", "layout-grid", L("便利ツール", "Tools")) +
    menu("account", "user-round", L("アカウント", "Account")) +
    menu("settings", "settings", L("設定", "Settings")) +
    menu("sync", "refresh-cw", L("今すぐ同期", "Sync now")) +
    "</div>"
  );
}
function render(keep = false) {
  if (!account) return;
  const scroll = keep ? $(".scroll")?.scrollTop : 0;
  const searching = keep && document.activeElement?.id === "search";
  const range = searching
    ? [$("#search").selectionStart, $("#search").selectionEnd]
    : null;
  nav.hidden = page === "edit";
  nav.innerHTML = [
    ["home", "house", L("ホーム", "Home")],
    ["notes", "notebook", L("メモ", "Notes")],
    ["tasks", "square-check", L("タスク", "Tasks")],
    ["calendar", "calendar-days", L("予定", "Calendar")],
    ["more", "ellipsis", L("その他", "More")],
  ]
    .map(([a, i, l]) =>
      B(
        a,
        "<i>" + I(i) + "</i>" + l,
        "tab",
        page === a ||
          (a === "more" && ["tools", "account", "settings"].includes(page)),
      ),
    )
    .join("");
  const banner =
    offline && page !== "edit"
      ? '<div class="chipline"><span class="grow">' +
        L("未接続・未送信 ", "Offline · Pending ") +
        dirty().length +
        "</span>" +
        B("sync", L("再試行", "Retry")) +
        "</div>"
      : "";
  app.innerHTML =
    banner + ({ home, notes: library, edit, tasks, calendar }[page] || other)();
  if (searching && $("#search")) {
    $("#search").focus({ preventScroll: true });
    $("#search").setSelectionRange(...range);
  }
  if (scroll && $(".scroll")) $(".scroll").scrollTop = scroll;
  if (page === "edit" && !preview) $("#body").value = current.body;
  if (page === "edit" && preview) {
    try {
      renderMarkdown(current.body, $(".md"));
    } catch {
      $(".md").textContent = current.body;
    }
  }
  status();
}
function go(a) {
  if (
    page === "edit" &&
    current &&
    current.id < 0 &&
    !current.dirty &&
    !current.sending
  ) {
    notes = notes.filter((n) => n !== current);
    current = null;
  }
  if (
    page === "edit" &&
    a !== "edit" &&
    current?.dirty &&
    auto &&
    !current.uncertain &&
    !current.conflict
  )
    save(current);
  close();
  page = a;
  preview = a === "edit" && current?.id > 0;
  render();
}
function openNote(n) {
  current = n;
  back = page === "home" ? "home" : "notes";
  go("edit");
  if (n.conflict) conflict(n);
}
app.oninput = (e) => {
  if (e.target.id === "search") {
    search = e.target.value;
    $("#rows").innerHTML = list();
  } else if (page === "edit") changed(e.isComposing);
};
app.oncompositionend = () => {
  if (page === "edit") changed();
};
function format(k) {
  const el = $("#body"),
    r = formatSelection(
      el.value,
      el.selectionStart,
      el.selectionEnd,
      ["bold", "italic", "h2", "bullet", "task", "quote", "code"][k],
    );
  el.value = r.value;
  el.focus();
  el.setSelectionRange(r.start, r.end);
  changed();
}
let scratch = "",
  calc = "";
function utility(k) {
  if (!k) {
    sheet(
      L("電卓", "Calculator"),
      '<div class="stat" id="result">' +
        (calc || "0") +
        '</div><div class="calc">' +
        [..."789÷456×123−0.C+"]
          .concat("⌫", "±", "%", "=")
          .map((s) => B("key:" + s, s))
          .join("") +
        "</div>",
    );
    return;
  }
  sheet(
    (en
      ? ["", "Character count", "Scratchpad", "Discord formatting"]
      : ["", "文字数", "一時メモ", "Discord 書式"])[k],
    '<textarea id="scratch" rows="7" placeholder="' +
      L("テキストを入力", "Enter text") +
      '">' +
      E(scratch) +
      "</textarea>" +
      (k === 1
        ? '<div class="stat" id="count"></div>'
        : k === 2
          ? "<small>" +
            L(
              "ログアウトまたはアプリの終了で消えます。",
              "Cleared on logout or when the app closes.",
            ) +
            "</small>"
          : '<div class="flex">' +
            B("discord:0", L("太文字", "Bold")) +
            B("discord:1", L("斜体", "Italic")) +
            B("discord:2", L("小声", "Subtext")) +
            "</div>"),
  );
  $("#scratch").value = scratch;
  $("#scratch").oninput = () => {
    scratch = $("#scratch").value;
    if ($("#count"))
      $("#count").textContent =
        Array.from(scratch).length + L("文字", " characters");
  };
  $("#scratch").oninput();
}
let operand = null,
  op = "",
  finished = false;
function press(s) {
  const ops = {
    "+": (a, b) => a + b,
    "−": (a, b) => a - b,
    "×": (a, b) => a * b,
    "÷": (a, b) => a / b,
  };
  if (s === "C") {
    operand = null;
    op = "";
    calc = "";
  } else if (s === "⌫") calc = calc.slice(0, -1);
  else if (s === "±") calc = String(-Number(calc));
  else if (s === "%") calc = String(Number(calc) / 100);
  else if (ops[s] || s === "=") {
    if (op && calc !== "")
      calc = String(+ops[op](operand, Number(calc)).toPrecision(11));
    if (s === "=") {
      op = "";
      finished = true;
      operand = null;
    } else {
      if (calc !== "" || operand === null) operand = Number(calc);
      op = s;
      calc = "";
    }
  } else {
    if (finished) calc = "";
    finished = false;
    if (calc.length < 16 && !(s === "." && calc.includes("."))) calc += s;
  }
  $("#result").textContent =
    (op ? operand + " " + op + " " : "") + (calc || "0");
  if (!isFinite(Number(calc)) && calc !== ".") {
    $("#result").textContent = "計算できません";
    calc = "";
    op = "";
    operand = null;
  }
}
async function mutate(path, data) {
  writing++;
  changes++;
  try {
    return await api(path, data);
  } finally {
    writing--;
    changes++;
    drainSync();
  }
}
function entry(a, i) {
  const task = a === "task",
    target = task ? jobs[i] : [...events, ...agenda].find((t) => t.id === i);
  const t = target || {
    title: "",
    description: "",
    due_date: today(),
    event_date: day,
    event_time: "10:00",
  };
  sheet(
    task ? L("タスク", "Task") : L("予定", "Event"),
    '<input maxlength="300" id="name" aria-label="' +
      L("タイトル", "Title") +
      '" placeholder="' +
      L("タイトル", "Title") +
      '" value="' +
      E(t.title) +
      '"><textarea rows="3" id="desc" placeholder="' +
      L("詳細", "Details") +
      '">' +
      E(t.description || "") +
      '</textarea><input type="date" id="date" value="' +
      E((task ? t.due_date : t.event_date) || "") +
      '">' +
      (task
        ? ""
        : '<input id="time" type="time" value="' +
          E(t.event_time || "") +
          '">') +
      B("submit", L("保存", "Save"), "primary block") +
      (target ? B("remove", L("削除", "Delete"), "block error") : ""),
  );
  $("#desc").value = t.description || "";
  const route = task ? "/tasks/" : "/calendar/";
  const send = async (del) => {
    if (writing) return;
    const title = $("#name").value.trim(),
      d = $("#date").value;
    if (!del && (!title || (!task && !d))) {
      toast(L("タイトルと日付を確認してください", "Check title and date"));
      return;
    }
    const payload = del
      ? {}
      : {
          title,
          description: $("#desc").value,
          ...(task
            ? { due_date: d, completed: Number(!!t.done) }
            : { event_date: d, event_time: $("#time").value }),
        };
    const panel = $(".sheet");
    panel.inert = true;
    try {
      await mutate(
        route + (target ? t.id + (del ? "/delete" : "/update") : "create"),
        payload,
      );
      close();
      taskFilter = 0;
      if (!task && !del && page === "calendar") {
        day = d;
        month = monthOf(day);
      }
      await refresh();
    } catch (e) {
      if (account) toast(message(e.message));
    } finally {
      panel.inert = false;
    }
  };
  $("[data-a=submit]").onclick = () => send(false);
  if (target)
    $("[data-a=remove]").onclick = (e) => {
      if (e.currentTarget.dataset.confirm) send(true);
      else {
        e.currentTarget.dataset.confirm = "1";
        e.currentTarget.textContent = L(
          "もう一度押して削除",
          "Tap again to delete",
        );
      }
    };
}
async function toggle(obj, field, path, key) {
  if (!obj || obj.busy) return;
  obj.busy = true;
  obj[field] = !obj[field];
  function show() {
    if (page !== "edit") render(true);
    else if (current === obj && $(".star"))
      $(".star").setAttribute("aria-pressed", obj.star);
  }
  show();
  try {
    await mutate(path, { [key]: Number(obj[field]) });
  } catch (e) {
    obj[field] = !obj[field];
    show();
    if (account) toast(message(e.message));
  } finally {
    obj.busy = false;
  }
}
window.goBack = () => {
  if (openSheet()) close();
  else if (page === "home" || page === "login") Device.background();
  else
    go(
      page === "edit"
        ? back
        : ["tools", "settings", "account"].includes(page)
          ? "more"
          : "home",
    );
};
async function act(action) {
  const [a, v] = action.split(":"),
    i = Number(v);
  if (a === "lang") {
    en = !en;
    localStorage.lang = en ? "en" : "ja";
    theme();
    if (account) render();
    else loginView();
    return;
  }
  if (!account) return;
  if (a === "dismiss") {
    close();
    return;
  }
  if (a === "mode") {
    mode = v;
    localStorage.mode = v;
    theme();
    render(true);
    return;
  }
  if (a === "sync") {
    await refresh(true);
    return;
  }
  if (a === "auto") {
    auto = !auto;
    localStorage.auto = auto ? "yes" : "no";
    if (auto) refresh();
    render();
    return;
  }
  if (a === "releases") {
    Device.releases();
    return;
  }
  if (a === "logout") {
    if (writing || notes.some((n) => n.sending)) {
      toast(L("保存中です", "Saving…"));
      return;
    }
    sheet(
      L("ログアウト", "Log out"),
      "<p>" +
        L(
          "未送信のメモはこの端末に残り、同じアカウントでの再ログイン後に開けます。",
          "Pending drafts remain on this device for your next login.",
        ) +
        "</p>" +
        B("signout", L("ログアウト", "Log out"), "primary block"),
    );
    return;
  }
  if (a === "signout") {
    if (!persist()) return;
    await api("/logout", {});
    expire();
    loginView();
    return;
  }
  if (a === "back") {
    window.goBack();
    return;
  }
  if (a === "new") {
    const n = {
      id: draftId(),
      title: "",
      body: "",
      folder: "",
      time: "",
      rev: "",
      star: false,
      pin: false,
    };
    notes.unshift(n);
    openNote(n);
    $("#title").focus();
    return;
  }
  if (a === "note") {
    const n = notes.find((n) => n.id === i);
    if (n) openNote(n);
    return;
  }
  if (a === "copy") {
    const n = current,
      dup = {
        ...n,
        id: draftId(),
        title: n.title.slice(0, 285) + L("（コピー）", " (copy)"),
        folder: "",
        pin: false,
        star: false,
        rev: "",
        conflict: null,
        uncertain: false,
        dirty: true,
        issue: false,
      };
    notes = notes.filter((x) => x !== n);
    if (n.conflict?.rev)
      notes.unshift({
        ...n,
        ...n.conflict,
        dirty: false,
        conflict: null,
        issue: false,
      });
    notes.unshift(dup);
    current = dup;
    close();
    persist();
    render();
    await save(dup, true);
    return;
  }
  if (a === "resend") {
    current.uncertain = false;
    close();
    await save(current, true);
    return;
  }
  if (a === "save") {
    if (!current.dirty && current.id < 0) changed();
    await save(current, true);
    return;
  }
  if (a === "preview") {
    preview = !preview;
    render();
    if (!preview) $("#body").focus();
    return;
  }
  if (a === "format") {
    format(i);
    return;
  }
  if (a === "search") {
    search = "";
    filter = 0;
    go("notes");
    $("#search").focus();
    return;
  }
  if (a === "clear") {
    search = "";
    filter = 0;
    render();
    return;
  }
  if (a === "noteMenu") {
    sheet(
      L("メモを整理", "Organize"),
      (current.id > 0
        ? menu(
            "pin",
            "pin",
            current.pin ? L("ピンを外す", "Unpin") : L("ピン留め", "Pin"),
          )
        : "") +
        menu(
          "trash",
          "trash-2",
          current.id > 0
            ? L("ゴミ箱へ移動", "Move to trash")
            : L("下書きを破棄", "Discard draft"),
        ),
    );
    return;
  }
  if (a === "pin") {
    close();
    await toggle(current, "pin", "/notes/" + current.id + "/pin", "is_pinned");
    return;
  }
  if (a === "trash") {
    sheet(
      L("このメモを削除しますか？", "Remove this note?"),
      "<p>" +
        L("未送信の変更は失われます。", "Pending changes will be discarded.") +
        "</p>" +
        B("delete", L("削除", "Delete"), "error block") +
        B("dismiss", L("キャンセル", "Cancel"), "block"),
    );
    return;
  }
  if (a === "delete") {
    const n = current;
    clearTimeout(n.timer);
    if (n.sending || writing) {
      toast(L("保存中です", "Saving…"));
      return;
    }
    if (n.id > 0) await mutate("/notes/" + n.id + "/delete", {});
    notes = notes.filter((x) => x !== n);
    current = null;
    persist();
    go("notes");
    return;
  }
  if (a === "star") {
    await toggle(
      notes.find((n) => n.id === i),
      "star",
      "/notes/" + i + "/favorite",
      "is_favorite",
    );
    return;
  }
  if (a === "filter") {
    filter = i;
    render();
    return;
  }
  if (a === "tf") {
    taskFilter = i;
    render();
    return;
  }
  if (a === "done") {
    const t = jobs[i];
    await toggle(t, "done", "/tasks/" + t.id + "/complete", "completed");
    return;
  }
  if (a === "task" || a === "event") {
    entry(a, i);
    return;
  }
  if (a === "day") {
    day = v;
    render(true);
    return;
  }
  if (a === "today" || a === "calendar") {
    await changeMonth(today());
    return;
  }
  if (a === "next" || a === "prev") {
    const d = new Date(month + "-01T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + (a === "next" ? 1 : -1));
    await changeMonth(dayInJapan.format(d));
    return;
  }
  if (
    ["more", "tools", "account", "settings", "home", "notes", "tasks"].includes(
      a,
    )
  ) {
    go(a);
    if (["home", "tasks", "notes"].includes(a)) refresh();
    return;
  }
  if (a === "utility") {
    utility(i);
    return;
  }
  if (a === "key") {
    press(v);
    return;
  }
  if (a === "discord") {
    const t = $("#scratch"),
      l = t.selectionStart,
      r = t.selectionEnd,
      m = ["**", "*", "-# "][i];
    if (i === 2) {
      let begin = t.value.lastIndexOf("\n", l - 1) + 1;
      t.setRangeText(
        m + t.value.slice(begin, r).replaceAll("\n", "\n" + m),
        begin,
        r,
        "end",
      );
    } else t.setRangeText(m + t.value.slice(l, r) + m, l, r, "end");
    t.focus();
    t.oninput();
  }
}
document.addEventListener("click", (e) => {
  if (e.target.classList.contains("pop")) {
    close();
    return;
  }
  const b = e.target.closest("button[data-a]");
  if (b && !b.disabled)
    act(b.dataset.a).catch((err) => {
      if (account) toast(message(err.message));
    });
});
document.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Escape") {
    e.preventDefault();
    window.goBack();
    return;
  }
  if (
    !openSheet() &&
    page === "edit" &&
    e.ctrlKey &&
    ["s", "b", "i"].includes(e.key)
  ) {
    e.preventDefault();
    if (e.key === "s") act("save");
    else if (!preview) format(e.key === "b" ? 0 : 1);
  }
});
theme();
loginView();
