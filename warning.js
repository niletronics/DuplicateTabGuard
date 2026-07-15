import { displayUrl } from "./lib/url.js";

const existingTitle = document.querySelector("#existing-title");
const existingUrl = document.querySelector("#existing-url");
const switchButton = document.querySelector("#switch-button");
const openButton = document.querySelector("#open-button");
const errorBox = document.querySelector("#error");

let tabId = null;

function setBusy(busy) {
  switchButton.disabled = busy;
  openButton.disabled = busy;
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  setBusy(false);
}

async function send(type) {
  const response = await chrome.runtime.sendMessage({ type, tabId });
  if (!response?.ok) {
    throw new Error(response?.error || "The extension could not complete that action.");
  }
  return response;
}

async function initialize() {
  const currentTab = await chrome.tabs.getCurrent();
  tabId = currentTab?.id;
  if (!Number.isInteger(tabId)) {
    throw new Error("The current tab could not be identified.");
  }

  const response = await send("GET_PROMPT");
  if (!response.prompt) {
    throw new Error("This duplicate-tab decision has expired. You can close this tab.");
  }

  existingTitle.textContent = response.prompt.existingTitle;
  const safeUrl = displayUrl(response.prompt.existingUrl);
  existingUrl.textContent = safeUrl;
  existingUrl.title = safeUrl;
  setBusy(false);
  switchButton.focus();
}

switchButton.addEventListener("click", async () => {
  setBusy(true);
  try {
    await send("SWITCH_TO_EXISTING");
  } catch (error) {
    showError(error.message);
  }
});

openButton.addEventListener("click", async () => {
  setBusy(true);
  try {
    await send("OPEN_DUPLICATE");
  } catch (error) {
    showError(error.message);
  }
});

setBusy(true);
initialize().catch((error) => showError(error.message));
