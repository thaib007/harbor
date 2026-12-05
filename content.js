try { sessionStorage.removeItem("harbor-reloaded"); } catch (err) { /* private mode */ }

// X renames these hooks. Update this block if a button stops finding the reply box.
const SELECTORS = {
  tweet: 'article[data-testid="tweet"]',
  tweetText: '[data-testid="tweetText"]',
  reply: '[data-testid="reply"]',
  actionGroup: '[role="group"]',
  composer: '[data-testid^="tweetTextarea_"], [role="textbox"]',
  editable: '[contenteditable="true"], [contenteditable="plaintext-only"], .public-DraftEditor-content',
  postButton: '[data-testid="tweetButton"], [data-testid="tweetButtonInline"]',
  dialog: '[role="dialog"], [aria-modal="true"]',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function plain(value) {
  return String(value || "").replace(/\u200b/g, "").replace(/\s+/g, " ").trim();
}

function ownArticle(node) {
  return node?.closest?.(SELECTORS.tweet) || null;
}

function actionBar(article) {
  const reply = [...article.querySelectorAll(SELECTORS.reply)].find((item) => ownArticle(item) === article);
  if (!reply) return null;
  return reply.closest(SELECTORS.actionGroup) || reply.parentElement;
}

function readPost(article) {
  const textNode = [...article.querySelectorAll(SELECTORS.tweetText)].find((item) => ownArticle(item) === article);
  const handleLink = [...article.querySelectorAll('a[href^="/"]')].find((item) => {
    const href = item.getAttribute("href") || "";
    return /^\/[A-Za-z0-9_]{1,30}$/.test(href) && ownArticle(item) === article;
  });
  return {
    text: (textNode?.innerText || "").trim(),
    author: (handleLink?.getAttribute("href") || "").replace(/^\//, ""),
  };
}

function editableIn(node) {
  if (!node) return null;
  if (node.matches?.(SELECTORS.editable)) return node;
  return node.querySelector?.(SELECTORS.editable) || null;
}

function shown(el) {
  if (!el?.isConnected) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 8 && rect.height > 8;
}

function isHomeBox(box, article) {
  if (!box) return true;
  if (box.closest(SELECTORS.dialog)) return false;
  if (article?.contains(box)) return false;
  if (!article) return true;
  return box.getBoundingClientRect().top < article.getBoundingClientRect().top - 8;
}

function textboxIn(root) {
  if (!root) return null;
  const nodes = [...root.querySelectorAll(SELECTORS.composer)];
  for (const node of nodes) {
    if (node.closest('[data-testid="SearchBox_Search_Input"], [data-testid="sidebarColumn"]')) continue;
    const box = editableIn(node) || node;
    if (shown(box)) return box;
  }
  return null;
}

function findComposer(article) {
  for (const dialog of document.querySelectorAll(SELECTORS.dialog)) {
    const box = textboxIn(dialog);
    if (box) return box;
  }
  if (!article) return null;
  const inside = textboxIn(article);
  if (inside && !isHomeBox(inside, article)) return inside;
  const top = article.getBoundingClientRect().top;
  const near = [...document.querySelectorAll(SELECTORS.composer)]
    .map((node) => editableIn(node) || node)
    .filter((box) => shown(box) && !isHomeBox(box, article) && box.getBoundingClientRect().top >= top - 8)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  return near[0] || null;
}

async function openComposer(article) {
  const already = findComposer(article);
  if (already) return already;
  await sleep(60);
  const reply = [...article.querySelectorAll(SELECTORS.reply)].find((item) => ownArticle(item) === article);
  try { reply?.click(); } catch (err) { /* the box may already be open */ }
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const box = findComposer(article);
    if (box) return box;
    await sleep(80);
  }
  return null;
}

function focused(el) {
  const active = document.activeElement;
  if (!active || active === document.body || active === document.documentElement) return false;
  return active === el || el.contains(active);
}

function needleOf(text) {
  const clean = plain(text);
  return clean.slice(0, Math.min(12, clean.length));
}

function landed(box, text) {
  const needle = needleOf(text);
  if (!box?.isConnected || !needle) return false;
  return plain(`${box.innerText || ""} ${box.textContent || ""}`).includes(needle);
}

function selectionInside(box) {
  const sel = document.getSelection?.();
  const node = sel?.anchorNode;
  if (!node) return false;
  return box === node || box.contains(node);
}

function boxWithText(article, text) {
  const dialog = findComposer(article);
  if (landed(dialog, text)) return dialog;
  return null;
}

function askPage(box, text) {
  return new Promise((resolve) => {
    document.querySelectorAll("[data-harbor-target]").forEach((node) => { delete node.dataset.harborTarget; });
    box.dataset.harborTarget = "1";
    const root = document.documentElement;
    delete root.dataset.harborResult;
    const timer = setTimeout(() => resolve("timeout"), 3500);
    const watcher = new MutationObserver(() => {
      const result = root.dataset.harborResult;
      if (!result) return;
      clearTimeout(timer);
      watcher.disconnect();
      delete root.dataset.harborResult;
      delete box.dataset.harborTarget;
      resolve(result);
    });
    watcher.observe(root, { attributes: true, attributeFilter: ["data-harbor-result"] });
    root.dataset.harborText = text;
  });
}

async function insertOnce(el, text) {
  const box = editableIn(el) || el;
  if (!box?.isConnected) return null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try { box.click(); } catch (err) { /* focus next */ }
    try { box.focus(); } catch (err) { /* focus next */ }
    await sleep(40);
    if (focused(box) || selectionInside(box)) break;
  }
  if (!focused(box) && !selectionInside(box)) return null;
  try {
    if (plain(box.innerText)) document.execCommand("selectAll", false, null);
    document.execCommand("insertText", false, text);
  } catch (err) {
    return null;
  }
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const live = findComposer(box.closest(SELECTORS.tweet)) || box;
    if (landed(live, text)) return live;
    if (landed(box, text)) return box;
    await sleep(40);
  }
  return null;
}

async function writeReply(article, text, opened) {
  const existing = boxWithText(article, text);
  if (existing) return { box: existing, posted: false };
  const box = (opened?.isConnected && opened) || findComposer(article);
  if (!box?.isConnected || isHomeBox(box, article)) return null;
  const result = await askPage(box, text);
  const live = boxWithText(article, text) || (landed(box, text) ? box : null);
  if (result === "posted") return { box: live || box, posted: true };
  if (live) return { box: live, posted: false };
  if (result === "nopost") return null;
  const wrote = await insertOnce(findComposer(article) || box, text);
  return wrote ? { box: wrote, posted: false } : null;
}

function postButtonFor(composer) {
  const dialog = composer.closest(SELECTORS.dialog);
  const buttons = [...(dialog || document).querySelectorAll(SELECTORS.postButton)].filter((button) => {
    if (button.disabled || button.getAttribute("aria-disabled") === "true") return false;
    if (dialog) return dialog.contains(button);
    return button.getAttribute("data-testid") === "tweetButtonInline";
  });
  if (!buttons.length) return null;
  const top = composer.getBoundingClientRect().top;
  return buttons.sort((a, b) => Math.abs(a.getBoundingClientRect().top - top) - Math.abs(b.getBoundingClientRect().top - top))[0];
}

async function clickPost(composer) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const button = postButtonFor(composer);
    if (button) {
      button.click();
      return true;
    }
    await sleep(100);
  }
  return false;
}

let actionLock = false;
let toastTimer = 0;
function toast(message) {
  let el = document.querySelector("[data-harbor-toast]");
  if (!el) {
    el = document.createElement("div");
    el.dataset.harborToast = "1";
    el.style.cssText = "position:fixed;z-index:2147483647;left:50%;top:16px;transform:translateX(-50%);background:#ff7a00;color:#111;border-radius:12px;padding:12px 16px;font:700 15px/1.35 Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);max-width:80vw;";
    document.documentElement.appendChild(el);
  }
  el.textContent = message;
  el.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = "none"; }, 6000);
}

function paint(button) {
  button.style.cssText = "appearance:none;border:0;border-radius:999px;background:#ff7a00;color:#fff;font:700 11px/1 Arial,sans-serif;padding:4px 8px;margin:0;cursor:pointer;";
}

function contextDead(error) {
  const message = String(error?.message || error || "");
  return /invalidated|context/i.test(message);
}

function refreshTab() {
  toast("X tab refresh koro, tarpor gm ba ai chapo.");
}

function askReply(message) {
  return new Promise((resolve, reject) => {
    let timer = 0;
    try {
      if (!chrome.runtime?.id) throw new Error("Extension context invalidated.");
      timer = setTimeout(() => reject(new Error("Reply didn't come. Nothing was posted.")), 28000);
      chrome.runtime.sendMessage(message, (response) => {
        clearTimeout(timer);
        let runtimeError = null;
        try { runtimeError = chrome.runtime.lastError; } catch (err) { runtimeError = err; }
        if (runtimeError) {
          reject(runtimeError);
          return;
        }
        resolve(response);
      });
    } catch (err) {
      clearTimeout(timer);
      reject(err);
    }
  });
}

async function onAction(article, mode, button) {
  if (actionLock || button.dataset.busy === "1") return;
  actionLock = true;
  button.dataset.busy = "1";
  const label = mode;
  button.textContent = "...";
  button.disabled = true;
  try {
    toast("Likhchi...");
    const post = readPost(article);
    const response = await askReply({
      type: "harbor-reply",
      mode,
      text: post.text,
      author: post.author,
    });
    if (!response?.ok || !response.text) throw new Error(response?.error || "Reply didn't come. Nothing was posted.");
    toast(response.text);
    const opened = await openComposer(article);
    if (!opened) throw new Error("Reply box khule na. X tab refresh kore abar try koro.");
    const written = await writeReply(article, response.text, opened);
    if (!written?.box) throw new Error(`Box didn't take it: ${response.text}`);
    if (!written.posted) {
      const posted = await clickPost(written.box);
      if (!posted) throw new Error("Reply is in the box, but Post stayed off.");
    }
    toast("Reply sent.");
  } catch (error) {
    console.error("[Harbor]", error);
    if (contextDead(error)) {
      refreshTab();
      return;
    }
    toast(error.message || "Reply failed.");
  } finally {
    actionLock = false;
    button.dataset.busy = "0";
    button.textContent = label;
    button.disabled = false;
    paint(button);
  }
}

function mount(article) {
  if (!article || article.closest(SELECTORS.dialog)) return;
  const bar = actionBar(article);
  if (!bar || bar.querySelector("[data-harbor-actions]")) return;
  const host = document.createElement("span");
  host.dataset.harborActions = "1";
  host.style.cssText = "display:inline-flex;gap:4px;margin-left:8px;align-items:center;";
  for (const mode of ["gm", "ai"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = mode;
    button.setAttribute("aria-label", mode === "gm" ? "Reply gm" : "Reply with ai");
    paint(button);
    button.addEventListener("mousedown", (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onAction(button.closest(SELECTORS.tweet) || article, mode, button);
    });
    host.appendChild(button);
  }
  bar.appendChild(host);
}

let scanTimer = 0;
function scan() {
  const host = location.hostname;
  if (!/(^|\.)x\.com$|(^|\.)twitter\.com$/.test(host)) return;
  for (const article of document.querySelectorAll(SELECTORS.tweet)) mount(article);
}

const observer = new MutationObserver(() => {
  clearTimeout(scanTimer);
  scanTimer = setTimeout(scan, 300);
});
observer.observe(document.documentElement, { childList: true, subtree: true });
scan();
window.addEventListener("popstate", scan);
