// Runs in the page so X's editor accepts the reply. No network calls.
(function () {
  if (window.__harborType) return;
  window.__harborType = true;

  const EDITABLE = '[contenteditable="true"], [contenteditable="plaintext-only"], .public-DraftEditor-content';

  function plain(value) {
    return String(value || "").replace(/\u200b/g, "").replace(/\s+/g, " ").trim();
  }

  function deepest(node) {
    if (!node) return null;
    const nested = node.querySelectorAll?.(EDITABLE);
    if (nested?.length) return nested[nested.length - 1];
    if (node.matches?.(EDITABLE)) return node;
    return node;
  }

  function pressPost(box) {
    const dialog = box.closest('[role="dialog"], [aria-modal="true"]');
    const buttons = [...(dialog || document).querySelectorAll('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]')].filter((button) => {
      if (button.disabled || button.getAttribute("aria-disabled") === "true") return false;
      if (dialog) return dialog.contains(button);
      return button.getAttribute("data-testid") === "tweetButtonInline";
    });
    if (!buttons.length) return false;
    const top = box.getBoundingClientRect().top;
    buttons.sort((a, b) => Math.abs(a.getBoundingClientRect().top - top) - Math.abs(b.getBoundingClientRect().top - top));
    buttons[0].click();
    return true;
  }

  function liveBox() {
    const marked = document.querySelector("[data-harbor-target='1']");
    if (marked?.isConnected) return deepest(marked);
    const dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"]');
    for (const dialog of dialogs) {
      const box = deepest(dialog.querySelector('[data-testid^="tweetTextarea_"]'));
      if (box?.isConnected) return box;
    }
    return null;
  }

  function hasText(box, text) {
    const needle = plain(text).slice(0, Math.min(12, plain(text).length));
    if (!needle) return false;
    return plain(`${box.innerText || ""} ${box.textContent || ""}`).includes(needle);
  }

  async function run(text) {
    let box = liveBox();
    if (!box?.isConnected) return "missing";
    try { box.click(); } catch (err) { /* focus next */ }
    try { box.focus(); } catch (err) { return "write"; }
    await new Promise((resolve) => setTimeout(resolve, 80));
    box = liveBox() || box;
    try {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    } catch (err) { /* insertText next */ }
    await new Promise((resolve) => setTimeout(resolve, 60));
    if (!hasText(box, text)) {
      try {
        box.focus();
        if (plain(box.innerText)) document.execCommand("selectAll", false, null);
        document.execCommand("insertText", false, text);
      } catch (err) {
        return "write";
      }
    }
    let landed = false;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      box = liveBox() || box;
      if (hasText(box, text)) {
        landed = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    if (!landed) return "write";
    for (let attempt = 0; attempt < 15; attempt += 1) {
      if (pressPost(box)) return "posted";
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    return "nopost";
  }

  let busy = false;
  function take() {
    const text = document.documentElement.dataset.harborText;
    if (!text || busy) return;
    busy = true;
    delete document.documentElement.dataset.harborText;
    run(text).then((result) => {
      document.documentElement.dataset.harborResult = result;
      busy = false;
    });
  }
  new MutationObserver(take).observe(document.documentElement, { attributes: true, attributeFilter: ["data-harbor-text"] });
  setInterval(take, 100);
})();
