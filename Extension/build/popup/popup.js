const ICON_USER = '<svg viewBox="0 0 16 16"><path d="M11 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/><path fill-rule="evenodd" d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm8-7a7 7 0 0 0-5.468 11.37C3.242 11.226 4.805 10 8 10s4.757 1.225 5.468 2.37A7 7 0 0 0 8 1z"/></svg>';
const DISCORD_ORIGIN = "https://discord.com/*";
const CACHE_KEY = "dtl_ui_cache_v1";
const IS_FIREFOX = /Firefox/i.test(navigator.userAgent);

const AV_COLORS = ["#5865F2", "#3BA55D", "#FAA61A", "#EB459E", "#ED4245", "#4E5D94"];

function genAvatar(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const bg = AV_COLORS[h % AV_COLORS.length];
  const initial = (seed.trim()[0] || "?").toUpperCase();
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72">' +
    '<rect width="72" height="72" rx="36" fill="' + bg + '"/>' +
    '<text x="36" y="46" font-family="system-ui,sans-serif" font-size="30" font-weight="600" ' +
    'fill="#ffffff" text-anchor="middle">' + initial + "</text></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let groups = [];
let selectedgroup = null;
let storageReady = false;
let lastRenderSig = "";

/* 轻量 UI 快照：仅存展示元数据（不存 token），用于第 0 帧同步渲染消除空壳闪烁 */
function buildUiSnapshot(list, sel) {
  return {
    selected: sel,
    groups: list.map(g => ({
      name: g.name,
      accounts: (g.accounts || []).map(a => ({ name: a.name, image: a.image || "" })),
    })),
  };
}

function writeUiCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(buildUiSnapshot(groups, selectedgroup)));
  } catch (e) {}
}

function readUiCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.groups)) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function save() {
  chrome.storage.local.set({ Group: groups, Selected: selectedgroup });
  writeUiCache();
}

/* ---------- Firefox MV3 host_permissions 检查与引导 ---------- */
function checkHostPermission() {
  if (!chrome.permissions || !chrome.permissions.contains) return;
  chrome.permissions.contains({ origins: [DISCORD_ORIGIN] }, granted => {
    const bar = $("#permBar");
    if (bar) bar.hidden = !!granted;
  });
}

function requestHostPermission(cb) {
  if (!chrome.permissions || !chrome.permissions.request) return cb && cb(true);
  chrome.permissions.request({ origins: [DISCORD_ORIGIN] }, granted => {
    const bar = $("#permBar");
    if (bar && granted) bar.hidden = true;
    if (cb) cb(!!granted);
  });
}

$("#grantPermBtn").addEventListener("click", () => {
  requestHostPermission(granted => {
    if (granted) toast("Permission granted");
    else toast("Permission denied", true);
  });
});

/* ---------- 登录：把 token 发送给当前 Discord 标签页 ---------- */
function messageContent(token, accountindex) {
  chrome.tabs.query(
    { active: true, currentWindow: true, url: ["*://discord.com/*"] },
    tabs => {
      if (!tabs || !tabs[0]) return toast("Open Discord tab first", true);
      chrome.tabs.sendMessage(tabs[0].id, { message: "login", token }, () => {
        const err = chrome.runtime.lastError;
        if (err && /Receiving end does not exist/i.test(err.message || "")) {
          return toast("Reload Discord tab", true);
        }
        const g = groups.find(x => x.name === selectedgroup);
        if (g && g.accounts[accountindex]) {
          g.accounts[accountindex].lastlogin = Date.now();
          save();
        }
        window.close();
      });
    },
  );
}

/* ---------- 渲染 ---------- */
function avatarFallback() {
  const s = document.createElement("span");
  s.className = "avatar fallback";
  s.innerHTML = ICON_USER;
  return s;
}

function avatarImg(src) {
  const im = document.createElement("img");
  im.className = "avatar";
  im.alt = "";
  im.draggable = false;
  im.decoding = "sync";
  im.addEventListener("error", () => im.replaceWith(avatarFallback()));
  im.src = src;
  return im;
}

function avatarEl(image) {
  return typeof image === "string" && image !== "" ? avatarImg(image) : avatarFallback();
}

function renderGroups() {
  const box = $("#groups");
  box.innerHTML = "";
  groups.forEach(g => {
    const b = document.createElement("button");
    b.className = "rail-group" + (g.name === selectedgroup ? " active" : "");
    b.dataset.group = g.name;
    b.dataset.tip = g.name + " (" + g.accounts.length + ")";
    b.draggable = true;
    b.innerHTML =
      '<span class="indicator"></span>' +
      '<span class="label"></span>';
    b.querySelector(".label").textContent = g.name.slice(0, 1).toUpperCase();
    box.appendChild(b);
  });
}

function renderAccounts() {
  const box = $("#accounts");
  box.innerHTML = "";
  const g = groups.find(x => x.name === selectedgroup);
  $("#groupTitle").textContent = g ? g.name : "No Group";
  $("#groupCount").textContent = g ? String(g.accounts.length) : "0";

  if (!g || !g.accounts.length) {
    box.innerHTML = '<div class="empty">' + ICON_USER + "<span>No accounts in this group</span></div>";
    return;
  }

  const frag = document.createDocumentFragment();
  g.accounts.forEach((a, i) => {
    const el = document.createElement("div");
    el.className = "account";
    el.dataset.index = i;
    el.draggable = true;
    el.appendChild(avatarEl(a.image));
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = a.name;
    el.appendChild(name);
    frag.appendChild(el);
  });

  const line = document.createElement("div");
  line.className = "drop-line";
  line.id = "dropLine";
  frag.appendChild(line);
  box.appendChild(frag);
}

function render(force) {
  const sig = JSON.stringify(buildUiSnapshot(groups, selectedgroup));
  if (!force && sig === lastRenderSig) return;
  lastRenderSig = sig;
  renderGroups();
  renderAccounts();
}

/* ---------- Modal 管理 ---------- */
const overlay = $("#overlay");
let accEditIndex = null;
let accEditGroup = null;
let importTargetGroup = null;

function resetModal(m) {
  m.querySelectorAll("input, textarea").forEach(i => { i.value = ""; });
  m.setAttribute("inert", "");
  if (m.id === "accountModal") {
    accEditIndex = null;
    accEditGroup = null;
  } else if (m.id === "importModal") {
    importTargetGroup = null;
  }
}

function setBackdropInert(on) {
  [".rail", ".main"].forEach(sel => {
    const el = $(sel);
    if (!el) return;
    if (on) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  });
}

function openModal(m) {
  $$(".modal").forEach(x => {
    x.classList.remove("active");
    if (x !== m) x.setAttribute("inert", "");
  });
  setBackdropInert(true);
  m.removeAttribute("inert");
  m.classList.add("active");
  overlay.classList.add("active");
  const focusEl = m.querySelector("input, textarea");
  if (focusEl) focusEl.focus();
}

function closeModal(m) {
  if (!m) return;
  m.classList.remove("active");
  resetModal(m);
  if (!$(".modal.active")) {
    overlay.classList.remove("active");
    setBackdropInert(false);
  }
}

function closeAll() {
  $$(".modal").forEach(m => {
    m.classList.remove("active");
    resetModal(m);
  });
  overlay.classList.remove("active");
  setBackdropInert(false);
}

function fillAccountForm(a) {
  const isEdit = a !== null;
  $("#accModalTitle").textContent = isEdit ? "Edit Account" : "Add Account";
  $("#confirmAccount").textContent = isEdit ? "Save Changes" : "Add Account";
  $("#accName").value = isEdit ? a.name : "";
  const img = isEdit && typeof a.image === "string" ? a.image : "";
  $("#accImage").value = img && !img.startsWith("data:") ? img : "";
  $("#accToken").value = isEdit ? (a.token || "") : "";
  updatePreview();
}

$("#openGroupModal").onclick = () => openModal($("#groupModal"));
$("#openAccountModal").onclick = () => {
  accEditIndex = null;
  accEditGroup = null;
  fillAccountForm(null);
  openModal($("#accountModal"));
};
$$("[data-close]").forEach(b => b.addEventListener("click", () => closeModal(b.closest(".modal"))));
overlay.addEventListener("click", closeAll);
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    closeAll();
    closeCtx();
  }
});

/* ---------- Toast ---------- */
function toast(text, err) {
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "");
  t.textContent = text;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), 1900);
}

/* ---------- 建组 ---------- */
$("#confirmGroup").onclick = () => {
  const name = $("#groupName").value.trim();
  if (!name) return toast("Enter group name", true);
  if (groups.some(g => g.name === name)) return toast("Group already exists", true);
  groups.push({ name, accounts: [] });
  selectedgroup = name;
  save();
  render(true);
  closeModal($("#groupModal"));
  toast("Group created");
};

/* ---------- 拉取 Discord 头像与当前标签页 Token ---------- */
async function fetchDiscordAvatar(token) {
  const res = await fetch("https://discord.com/api/v10/users/@me", {
    headers: { Authorization: token, "Content-Type": "application/json" },
  });
  if (res.status === 401) throw new Error("Invalid token");
  if (!res.ok) throw new Error("HTTP " + res.status);
  const u = await res.json();
  const animated = typeof u.avatar === "string" && u.avatar.startsWith("a_");
  const url = u.avatar
    ? "https://cdn.discordapp.com/avatars/" + u.id + "/" + u.avatar + (animated ? ".gif" : ".png") + "?size=128"
    : "https://cdn.discordapp.com/embed/avatars/" + (Number(BigInt(u.id) >> 22n) % 6) + ".png";
  return { name: u.global_name || u.username, url };
}

$("#fetchAvatar").addEventListener("click", async () => {
  const token = $("#accToken").value.trim();
  if (!token) return toast("Enter token first", true);
  const btn = $("#fetchAvatar");
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Fetching…";
  try {
    const { name, url } = await fetchDiscordAvatar(token);
    if (!$("#accName").value.trim()) $("#accName").value = name;
    $("#accImage").value = url;
    updatePreview();
    toast("Loaded: " + name);
  } catch (e) {
    toast("Failed: " + e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
});

$("#fetchToken").addEventListener("click", () => {
  const btn = $("#fetchToken");
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Reading…";
  chrome.tabs.query({ active: true, currentWindow: true, url: ["*://discord.com/*"] }, tabs => {
    if (!tabs || !tabs[0]) {
      btn.disabled = false;
      btn.textContent = label;
      return toast("Open Discord tab first", true);
    }
    chrome.tabs.sendMessage(tabs[0].id, { message: "readtoken" }, res => {
      btn.disabled = false;
      btn.textContent = label;
      const err = chrome.runtime.lastError;
      if (err || !res || !res.token) return toast("No token found", true);
      $("#accToken").value = res.token;
      $("#fetchAvatar").click();
    });
  });
});

function updatePreview() {
  const name = $("#accName").value.trim();
  const url = $("#accImage").value.trim();
  const p = $("#avatarPreview");
  const src = url || (name ? genAvatar(name) : "");
  p.innerHTML = "";
  if (src) {
    p.classList.add("has");
    p.appendChild(avatarImg(src));
  } else {
    p.classList.remove("has");
    p.appendChild(avatarFallback());
  }
}
$("#accName").addEventListener("input", updatePreview);
$("#accImage").addEventListener("input", updatePreview);

$("#confirmAccount").onclick = () => {
  const name = $("#accName").value.trim();
  const image = $("#accImage").value.trim();
  const token = $("#accToken").value.trim();
  if (!name || !token) return toast("Fill in name and token", true);
  const isEdit = accEditIndex !== null;
  const g = groups.find(x => x.name === (isEdit ? accEditGroup : selectedgroup));
  if (!g) return toast("Select a group first", true);
  if (g.accounts.some((a, i) => i !== accEditIndex && a.token === token)) {
    return toast("Account already exists", true);
  }
  if (isEdit) {
    const a = g.accounts[accEditIndex];
    if (!a) return toast("Account not found", true);
    a.name = name;
    a.token = token;
    a.image = image || genAvatar(name);
  } else {
    g.accounts.push({ name, image: image || genAvatar(name), token, lastlogin: Date.now() });
  }
  accEditIndex = null;
  accEditGroup = null;
  save();
  render(true);
  closeModal($("#accountModal"));
  toast(isEdit ? "Account updated" : "Account added");
};

$("#groups").addEventListener("click", e => {
  const b = e.target.closest(".rail-group");
  if (!b || b.dataset.group === selectedgroup) return;
  selectedgroup = b.dataset.group;
  save();
  render(true);
});

/* ---------- 右键菜单 ---------- */
const ctxAcc = $("#accCtx");
const ctxGrp = $("#grpCtx");
const fileInput = $("#fileInput");
let ctxTarget = null;

function closeCtx() {
  ctxAcc.classList.remove("show");
  ctxGrp.classList.remove("show");
  ctxTarget = null;
}

function openCtx(menu, x, y, target) {
  closeCtx();
  ctxTarget = target;
  menu.classList.add("show");
  const p = $("#popup").getBoundingClientRect();
  const pad = 8;
  menu.style.left = Math.max(pad, Math.min(x, p.width - menu.offsetWidth - pad)) + "px";
  menu.style.top = Math.max(pad, Math.min(y, p.height - menu.offsetHeight - pad)) + "px";
}

$("#accounts").addEventListener("contextmenu", e => {
  const card = e.target.closest(".account");
  if (!card) return;
  e.preventDefault();
  const p = $("#popup").getBoundingClientRect();
  openCtx(ctxAcc, e.clientX - p.left, e.clientY - p.top, { index: +card.dataset.index });
});

$("#groups").addEventListener("contextmenu", e => {
  const b = e.target.closest(".rail-group");
  if (!b) return;
  e.preventDefault();
  const p = $("#popup").getBoundingClientRect();
  openCtx(ctxGrp, e.clientX - p.left, e.clientY - p.top, { name: b.dataset.group });
});

function normalizeAccounts(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const name = typeof raw.name === "string" && raw.name !== "" ? raw.name : "Unnamed";
    const token = typeof raw.token === "string" ? raw.token : "";
    const image = typeof raw.image === "string" && raw.image !== "" ? raw.image : genAvatar(name);
    const lastlogin = typeof raw.lastlogin === "number" ? raw.lastlogin : null;
    out.push({ name, image, token, lastlogin });
  }
  if (list.length && !out.length) return null;
  return out;
}

ctxAcc.addEventListener("click", e => {
  const act = e.target.dataset.act;
  if (!act || !ctxTarget) return;
  const g = groups.find(x => x.name === selectedgroup);
  const i = ctxTarget.index;
  closeCtx();
  if (!g || !g.accounts[i]) return toast("Account not found", true);
  if (act === "update") {
    accEditIndex = i;
    accEditGroup = selectedgroup;
    fillAccountForm(g.accounts[i]);
    openModal($("#accountModal"));
  } else if (act === "delete") {
    g.accounts.splice(i, 1);
    save();
    render(true);
    toast("Account deleted");
  }
});

ctxGrp.addEventListener("click", e => {
  const act = e.target.dataset.act;
  if (!act || !ctxTarget) return;
  const g = groups.find(x => x.name === ctxTarget.name);
  closeCtx();
  if (!g) return toast("Group not found", true);
  if (act === "delete") {
    if (g.name === selectedgroup) return toast("Cannot delete active group", true);
    groups = groups.filter(x => x !== g);
    save();
    render(true);
    toast("Group deleted");
  } else if (act === "export") {
    const blob = new Blob([JSON.stringify(g.accounts, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    chrome.downloads.download({ url, filename: g.name + ".json" }, () => {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });
    toast("Group exported");
  } else if (act === "import") {
    importTargetGroup = g.name;
    $("#importModalTitle").textContent = "Import to " + g.name;
    $("#importText").value = "";
    /* Firefox / Zen 下文件选择弹窗会直接关闭扩展 popup，因此仅显示粘贴 JSON */
    $("#importFileRow").hidden = IS_FIREFOX;
    openModal($("#importModal"));
  }
});

$("#pickImportFile").addEventListener("click", () => {
  fileInput.value = "";
  fileInput.onchange = () => {
    const f = fileInput.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { $("#importText").value = String(rd.result || ""); };
    rd.readAsText(f);
  };
  fileInput.click();
});

$("#confirmImport").addEventListener("click", () => {
  const raw = $("#importText").value.trim();
  if (!raw) return toast("Paste JSON first", true);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return toast("Invalid JSON", true);
  }
  const accounts = normalizeAccounts(parsed);
  if (!accounts) return toast("Invalid JSON array", true);
  const target = groups.find(x => x.name === importTargetGroup);
  if (!target) return toast("Group not found", true);
  target.accounts = accounts;
  save();
  render(true);
  closeModal($("#importModal"));
  toast("Imported " + accounts.length + " accounts");
});

document.addEventListener("click", e => {
  if (!(e.target instanceof Element) || !e.target.closest(".ctxmenu")) closeCtx();
});
document.addEventListener("contextmenu", e => {
  if (!(e.target instanceof Element) || !e.target.closest(".account,.rail-group")) closeCtx();
});
$("#accounts").addEventListener("scroll", closeCtx);
window.addEventListener("blur", closeCtx);

/* ---------- 点击账号登录 ---------- */
$("#accounts").addEventListener("click", e => {
  if (dragGuard) {
    dragGuard = false;
    return;
  }
  const card = e.target.closest(".account");
  if (!card) return;
  if (!storageReady) return;
  const g = groups.find(x => x.name === selectedgroup);
  const i = +card.dataset.index;
  const a = g && g.accounts[i];
  if (!a || !a.token) return toast("No token for this account", true);
  messageContent(a.token, i);
});

/* ---------- 拖拽排序 ---------- */
let drag = null;
let dragGuard = false;
let dragGuardTimer = 0;

function armDragGuard() {
  dragGuard = true;
  clearTimeout(dragGuardTimer);
  dragGuardTimer = setTimeout(() => { dragGuard = false; }, 80);
}

function endDrag() {
  drag = null;
  const line = $("#dropLine");
  if (line) line.classList.remove("show");
  $$(".dragging").forEach(el => el.classList.remove("dragging"));
  $$(".drop-target").forEach(el => el.classList.remove("drop-target"));
  $(".rail").classList.remove("acc-dragging");
}

function dropIndexAt(container, sel, clientY) {
  const els = $$(sel, container);
  for (let i = 0; i < els.length; i++) {
    const r = els[i].getBoundingClientRect();
    if (clientY < r.top + r.height / 2) return i;
  }
  return els.length;
}

function nearestGroup(clientY) {
  const els = $$(".rail-group", $("#groups"));
  if (!els.length) return null;
  let best = els[0];
  let bd = Infinity;
  els.forEach(el => {
    const r = el.getBoundingClientRect();
    const d = Math.abs(clientY - (r.top + r.height / 2));
    if (d < bd) {
      bd = d;
      best = el;
    }
  });
  return best;
}

function showDropLine(index) {
  const line = $("#dropLine");
  if (!line) return;
  const cards = $$(".account", $("#accounts"));
  let y = 8;
  if (cards.length) {
    if (index < cards.length) y = cards[index].offsetTop - 2;
    else {
      const last = cards[cards.length - 1];
      y = last.offsetTop + last.offsetHeight + 1;
    }
  }
  line.style.top = y + "px";
  line.classList.add("show");
}

function markTarget(el) {
  $$(".drop-target").forEach(x => x.classList.remove("drop-target"));
  if (el) el.classList.add("drop-target");
}

$("#accounts").addEventListener("dragstart", e => {
  const card = e.target.closest(".account");
  if (!card || !groups.some(x => x.name === selectedgroup)) return;
  drag = { kind: "account", group: selectedgroup, index: +card.dataset.index };
  card.classList.add("dragging");
  $(".rail").classList.add("acc-dragging");
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", selectedgroup);
});

$("#accounts").addEventListener("dragover", e => {
  if (!drag || drag.kind !== "account") return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  showDropLine(dropIndexAt($("#accounts"), ".account", e.clientY));
});

$("#accounts").addEventListener("drop", e => {
  if (!drag || drag.kind !== "account") return;
  e.preventDefault();
  armDragGuard();
  const to = dropIndexAt($("#accounts"), ".account", e.clientY);
  const d = drag;
  endDrag();
  moveAccount(d.group, d.index, d.group, to);
});

$("#groups").addEventListener("dragstart", e => {
  const el = e.target.closest(".rail-group");
  if (!el) return;
  drag = { kind: "group", index: groups.findIndex(x => x.name === el.dataset.group) };
  el.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", el.dataset.group);
});

$("#groups").addEventListener("dragover", e => {
  if (!drag) return;
  if (drag.kind === "account") {
    const el = nearestGroup(e.clientY);
    if (!el || el.dataset.group === drag.group) {
      markTarget(null);
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    markTarget(el);
  } else {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    markTarget(nearestGroup(e.clientY));
  }
});

$("#groups").addEventListener("drop", e => {
  if (!drag) return;
  e.preventDefault();
  armDragGuard();
  const d = drag;
  if (d.kind === "account") {
    const el = nearestGroup(e.clientY);
    endDrag();
    if (el) moveAccount(d.group, d.index, el.dataset.group, Infinity);
  } else {
    const to = dropIndexAt($("#groups"), ".rail-group", e.clientY);
    endDrag();
    moveGroup(d.index, to);
  }
});

document.addEventListener("dragend", () => {
  armDragGuard();
  endDrag();
});

function moveAccount(fromName, fromIdx, toName, toIdx) {
  const src = groups.find(x => x.name === fromName);
  const dst = groups.find(x => x.name === toName);
  if (!src || !dst) return;
  const item = src.accounts[fromIdx];
  if (!item) return;
  if (src === dst && toIdx === Infinity) return;
  if (src !== dst && dst.accounts.some(a => a.token === item.token)) {
    return toast("Account already exists", true);
  }
  src.accounts.splice(fromIdx, 1);
  let at;
  if (src === dst) {
    at = toIdx > fromIdx ? toIdx - 1 : toIdx;
    if (at === fromIdx) {
      src.accounts.splice(fromIdx, 0, item);
      return;
    }
  } else {
    at = dst.accounts.length;
  }
  dst.accounts.splice(at, 0, item);
  save();
  render(true);
  if (src !== dst) toast("Moved to " + dst.name);
}

function moveGroup(from, to) {
  if (from < 0 || to < 0 || from === to) return;
  const [g] = groups.splice(from, 1);
  groups.splice(to > from ? to - 1 : to, 0, g);
  save();
  render(true);
}

/* ---------- 左侧分组 Tooltip ---------- */
const tipEl = $("#tip");
const popupEl = $("#popup");

function showTip(el) {
  const text = el.dataset.tip;
  if (!text) return;
  const pr = popupEl.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  tipEl.textContent = text;
  tipEl.style.top = (r.top - pr.top + r.height / 2) + "px";
  tipEl.classList.add("show");
}

$(".rail").addEventListener("mouseover", e => {
  const el = e.target.closest("[data-tip]");
  if (el) showTip(el);
});
$(".rail").addEventListener("mouseout", e => {
  if (e.target.closest("[data-tip]")) tipEl.classList.remove("show");
});

/* ---------- 启动：第 0 帧先用同步快照铺界面，再由 storage.local 补全真实数据 ---------- */
const cached = readUiCache();
if (cached && cached.groups.length) {
  groups = cached.groups;
  selectedgroup = cached.selected || groups[0].name;
  render(true);
}

checkHostPermission();

chrome.storage.local.get(null, a => {
  groups = Array.isArray(a.Group) ? a.Group : [];
  selectedgroup = a.Selected || (groups[0] && groups[0].name) || null;
  if (!groups.length) {
    groups = [{ name: "Default", accounts: [] }];
    selectedgroup = "Default";
    save();
  } else {
    writeUiCache();
  }
  storageReady = true;
  render(false);
});
