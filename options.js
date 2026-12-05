const keyInput = document.getElementById("key");
const modelInput = document.getElementById("model");
const status = document.getElementById("status");

chrome.storage.local.get({ xaiKey: "", model: "grok-4.3" }).then((stored) => {
  keyInput.value = stored.xaiKey || "";
  modelInput.value = stored.model || "grok-4.3";
});

document.getElementById("save").addEventListener("click", async () => {
  await chrome.storage.local.set({
    xaiKey: keyInput.value.trim(),
    model: modelInput.value.trim() || "grok-4.3",
  });
  status.textContent = "Saved.";
});
