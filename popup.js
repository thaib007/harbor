const box = document.querySelector("#instruction");
const status = document.querySelector("#status");

chrome.storage.local.get("harborInstruction", (data) => {
  box.value = data?.harborInstruction || "";
});

document.querySelector("#save").addEventListener("click", () => {
  const instruction = box.value.trim().slice(0, 600);
  chrome.storage.local.set({ harborInstruction: instruction }, () => {
    status.textContent = instruction
      ? "Saved. Next gm/ai ei style e hobe."
      : "Cleared. Default voice back.";
  });
});
