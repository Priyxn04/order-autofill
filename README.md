# Order Autofill — AI Cart Filler

A Chrome extension (Manifest V3) that turns a **photo of an order list** plus a **product catalog PDF** into a filled B2B ordering cart. It reads both files, uses a multimodal AI call to match each item to its catalog product code, lets you review and correct the results, and auto-fills the portal's quick-order form.

Built to replace a tedious manual workflow: cross-referencing a scribbled order sheet against a multi-page catalog and typing each code and quantity by hand.

## What it does

1. **Reads an order photo** — handwritten or printed, abbreviations and all.
2. **Reads a catalog PDF** — product names, codes, pack sizes, categories.
3. **Matches** each item to its code using a vision + document AI call that returns structured JSON.
4. **Review step** — an editable table where you fix any code, adjust quantities, and **pin** recurring items so they always resolve to the same code.
5. **Autofills** the portal's quick-order rows (code + quantity), adding rows as needed.

## Why it's interesting

- **Multimodal matching** — combines an image input (the order photo) and a document input (the catalog PDF) in a single structured-output AI call.
- **Primary-vs-accessory disambiguation** — naive keyword matching often grabs an accessory (a lid instead of the container it belongs to). The prompt enforces a primary-product rule, and a user-editable pin layer overrides the model for known items.
- **Framework-safe form filling** — sets input values through the native value setter and dispatches `input`/`change` events so React/Vue controlled inputs register the change.
- **Privacy by default** — the API key lives in `chrome.storage.local`, and the `.gitignore` blocks catalogs and order photos from ever being committed.

## Setup

1. Clone the repo.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select this folder.
3. Open the extension, go to **Settings**, and paste your Anthropic API key (stored locally only).
4. Adjust the `SELECTORS` block at the top of `content.js` to match your ordering portal's markup.

## How it's organized

| File | Role |
|------|------|
| `popup.html` / `popup.css` / `popup.js` | UI: file inputs, settings, and the review table |
| `background.js` | Service worker: the AI matching call and JSON parsing |
| `content.js` | Injected into the portal page to fill the form |
| `manifest.json` | Manifest V3 config |

## Notes

This is a developer-mode extension (load unpacked), not a Chrome Web Store listing. Selectors are intentionally generic — point them at whichever ordering portal you use. No vendor, catalog, or real product data is included.
