// Popup controller: collects inputs, asks the background worker to match
// items against the catalog, renders an editable review table, and triggers
// the autofill on the active tab.

const els = {
  settingsToggle: document.getElementById("settingsToggle"),
  settings: document.getElementById("settings"),
  apiKey: document.getElementById("apiKey"),
  saveKey: document.getElementById("saveKey"),
  orderPhoto: document.getElementById("orderPhoto"),
  catalogPdf: document.getElementById("catalogPdf"),
  matchBtn: document.getElementById("matchBtn"),
  status: document.getElementById("status"),
  results: document.getElementById("results"),
  tableBody: document.querySelector("#resultsTable tbody"),
  fillBtn: document.getElementById("fillBtn"),
};

let lastMatches = [];

// --- Settings ---------------------------------------------------------------
els.settingsToggle.addEventListener("click", () => {
  els.settings.classList.toggle("hidden");
});

chrome.storage.local.get(["apiKey"], (r) => {
  if (r.apiKey) els.apiKey.value = r.apiKey;
});

els.saveKey.addEventListener("click", () => {
  chrome.storage.local.set({ apiKey: els.apiKey.value.trim() }, () => {
    setStatus("Key saved locally.");
    refreshMatchButton();
  });
});

// --- File handling ----------------------------------------------------------
[els.orderPhoto, els.catalogPdf].forEach((input) =>
  input.addEventListener("change", refreshMatchButton)
);

function refreshMatchButton() {
  chrome.storage.local.get(["apiKey"], (r) => {
    els.matchBtn.disabled = !(
      r.apiKey && els.orderPhoto.files[0] && els.catalogPdf.files[0]
    );
  });
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// --- Matching ---------------------------------------------------------------
els.matchBtn.addEventListener("click", async () => {
  setStatus("Reading files...");
  els.matchBtn.disabled = true;
  try {
    const [photo, pdf, saved] = await Promise.all([
      readAsBase64(els.orderPhoto.files[0]),
      readAsBase64(els.catalogPdf.files[0]),
      new Promise((res) => chrome.storage.local.get(["pins"], (r) => res(r.pins || {}))),
    ]);

    setStatus("Matching items with AI...");
    const res = await chrome.runtime.sendMessage({
      type: "MATCH_ITEMS",
      photoBase64: photo,
      photoType: els.orderPhoto.files[0].type,
      pdfBase64: pdf,
      pins: saved,
    });

    if (res.error) throw new Error(res.error);
    lastMatches = res.matches || [];
    renderResults(lastMatches);
    setStatus(`Matched ${lastMatches.length} item(s).`);
  } catch (e) {
    setStatus("Error: " + e.message);
  } finally {
    refreshMatchButton();
  }
});

function renderResults(matches) {
  els.tableBody.innerHTML = "";
  matches.forEach((m, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(m.item)}</td>
      <td><input type="text" data-i="${i}" data-f="code" value="${escapeHtml(m.code)}"/></td>
      <td><input type="number" min="1" data-i="${i}" data-f="qty" value="${m.qty || 1}"/></td>
      <td><input type="checkbox" data-i="${i}" data-f="pin"/></td>`;
    els.tableBody.appendChild(tr);
  });
  els.tableBody.addEventListener("input", onCellEdit);
  els.results.classList.remove("hidden");
}

function onCellEdit(e) {
  const i = +e.target.dataset.i;
  const f = e.target.dataset.f;
  if (f === "code") lastMatches[i].code = e.target.value;
  if (f === "qty") lastMatches[i].qty = +e.target.value;
  if (f === "pin") lastMatches[i].pin = e.target.checked;
}

// --- Fill -------------------------------------------------------------------
els.fillBtn.addEventListener("click", async () => {
  // Persist any newly pinned items so they resolve to the same code next time.
  const pins = {};
  lastMatches.forEach((m) => { if (m.pin) pins[m.item.toLowerCase()] = m.code; });
  if (Object.keys(pins).length) {
    chrome.storage.local.get(["pins"], (r) => {
      chrome.storage.local.set({ pins: { ...(r.pins || {}), ...pins } });
    });
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  const rows = lastMatches
    .filter((m) => m.code)
    .map((m) => ({ code: m.code, qty: m.qty || 1 }));
  chrome.tabs.sendMessage(tab.id, { type: "AUTOFILL", rows });
  setStatus(`Sent ${rows.length} row(s) to the page.`);
});

// --- Helpers ----------------------------------------------------------------
function setStatus(t) { els.status.textContent = t; }
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

refreshMatchButton();
