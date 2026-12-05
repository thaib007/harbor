importScripts("prompt.js");

try { importScripts("secrets.js"); } catch (e) {}
const LLM7_KEY = typeof HARBOR_LLM7_KEY === "string" ? HARBOR_LLM7_KEY : "";
let skipKeyUntil = 0;
let skipOvhUntil = 0;
let skipPollinationsUntil = 0;

function shape(text) {
  let out = String(text || "").replace(/^["']+|["']+$/g, "").trim();
  out = out.replace(/^(reply|response)\s*:\s*/i, "");
  out = out.replace(/https?:\S+/gi, "");
  out = out.replace(/[@#]\S+/g, "");
  out = out.replace(/[—–―−]/g, ", ");
  const lines = out.split(/\n+/).map((line) => line.replace(/[ \t]{2,}/g, " ").trim()).filter(Boolean).slice(0, 2);
  out = lines.join("\n").trim();
  if (/made me smile|hope today|good start|sounds nice|great point|love this|game changer/i.test(out)) return "";
  return out;
}

function replyText(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return shape(content);
  if (Array.isArray(content)) return shape(content.map((part) => part?.text || "").join("\n"));
  return "";
}

function messagesFor(message, instruction) {
  const mode = message.mode === "gm" ? "gm" : "ai";
  const post = String(message.text || "").trim().slice(0, 800);
  const author = String(message.author || "").replace(/^@/, "").slice(0, 40);
  const extra = String(instruction || "").trim().slice(0, 600);
  const system = extra
    ? `${HARBOR_SYSTEM_PROMPT}\n\nThe user set this style for the comments right now. Follow it:\n${extra}`
    : HARBOR_SYSTEM_PROMPT;
  return [
    { role: "system", content: system },
    { role: "user", content: `Button: ${mode}\nAuthor: ${author || "unknown"}\nPost:\n${post || "(no text, media only)"}` },
  ];
}

function loadInstruction() {
  return new Promise((resolve) => {
    chrome.storage.local.get("harborInstruction", (data) => {
      if (chrome.runtime.lastError) {
        resolve("");
        return;
      }
      resolve(data?.harborInstruction || "");
    });
  });
}

async function complete(url, headers, model, messages, timeout) {
  const response = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(timeout),
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ model, temperature: 0.9, max_tokens: 60, messages }),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 429 || response.status === 402) {
    const raw = String(data?.error?.message || data?.message || "");
    const seconds = Number(raw.match(/retry (?:after|in) (\d+)/i)?.[1] || 20);
    const error = new Error("busy");
    error.status = response.status;
    error.wait = Math.min(seconds, 60);
    throw error;
  }
  if (!response.ok) throw new Error("fail");
  const text = replyText(data);
  if (!text) throw new Error("empty");
  return text;
}

function rememberSkip(error, mark) {
  if ((error?.status === 429 || error?.status === 402) && error.wait >= 30) {
    mark(Date.now() + error.wait * 1000);
  }
}

async function nextReply(messages) {
  const attempts = [];
  if (LLM7_KEY && Date.now() >= skipKeyUntil) {
    attempts.push(() => complete(
      "https://api.llm7.io/v1/chat/completions",
      { Authorization: `Bearer ${LLM7_KEY}` },
      "fast",
      messages,
      8000,
    ).catch((error) => {
      rememberSkip(error, (until) => { skipKeyUntil = until; });
      throw error;
    }));
  }
  if (Date.now() >= skipPollinationsUntil) {
    attempts.push(() => complete(
      "https://text.pollinations.ai/openai",
      {},
      "openai",
      messages,
      14000,
    ).catch((error) => {
      rememberSkip(error, (until) => { skipPollinationsUntil = until; });
      throw error;
    }));
  }
  if (Date.now() >= skipOvhUntil) {
    attempts.push(() => complete(
      "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions",
      {},
      "Mistral-Small-3.2-24B-Instruct-2506",
      messages,
      5000,
    ).catch((error) => {
      rememberSkip(error, (until) => { skipOvhUntil = until; });
      throw error;
    }));
  }
  if (!attempts.length && LLM7_KEY) {
    attempts.push(() => complete(
      "https://api.llm7.io/v1/chat/completions",
      { Authorization: `Bearer ${LLM7_KEY}` },
      "fast",
      messages,
      8000,
    ));
  }
  for (const attempt of attempts) {
    try {
      const text = await attempt();
      if (text) return text;
    } catch (err) { /* try the next model */ }
  }
  throw new Error("Reply didn't come. Nothing was posted.");
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "harbor-reply") return;
  loadInstruction().then((instruction) => nextReply(messagesFor(message, instruction)))
    .then((text) => sendResponse({ ok: true, text }))
    .catch((error) => sendResponse({ ok: false, error: error.message || "Reply didn't come. Nothing was posted." }));
  return true;
});
