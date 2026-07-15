import { displayUrl } from "./lib/url.js";

const count = document.querySelector("#count");
const detail = document.querySelector("#detail");
const groupsList = document.querySelector("#groups");
const emptyState = document.querySelector("#empty");
const errorBox = document.querySelector("#error");
const closeButton = document.querySelector("#close-button");

let closableCount = 0;

async function send(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.error || "The extension could not complete that action.");
  }
  return response;
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function renderGroups(groups) {
  groupsList.replaceChildren();

  for (const group of groups) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    const url = document.createElement("span");
    const duplicateText = document.createElement("span");

    item.className = "group";
    title.textContent = group.keeper.title;
    title.title = group.keeper.title;
    const safeUrl = displayUrl(group.normalizedUrl);
    url.textContent = safeUrl;
    url.title = safeUrl;
    duplicateText.textContent = `${group.duplicates.length} newer duplicate${group.duplicates.length === 1 ? "" : "s"}`;

    item.append(title, url, duplicateText);
    groupsList.append(item);
  }
}

async function refresh() {
  const response = await send({ type: "SCAN_DUPLICATES" });
  closableCount = response.closableCount;
  count.textContent = closableCount
    ? `${closableCount} duplicate${closableCount === 1 ? "" : "s"} found`
    : "No duplicates found";
  detail.textContent = response.groups.length
    ? `Across ${response.groups.length} page${response.groups.length === 1 ? "" : "s"}`
    : "Your open web tabs are unique";
  emptyState.hidden = response.groups.length > 0;
  closeButton.disabled = closableCount === 0;
  closeButton.textContent = closableCount
    ? `Close ${closableCount} newer duplicate${closableCount === 1 ? "" : "s"}`
    : "Close newer duplicates";
  renderGroups(response.groups);
}

closeButton.addEventListener("click", async () => {
  if (!closableCount) {
    return;
  }

  closeButton.disabled = true;
  errorBox.hidden = true;
  try {
    const response = await send({ type: "CLOSE_DUPLICATES" });
    count.textContent = `${response.closedCount} duplicate${response.closedCount === 1 ? "" : "s"} closed`;
    await refresh();
  } catch (error) {
    showError(error.message);
    closeButton.disabled = false;
  }
});

refresh().catch((error) => showError(error.message));
