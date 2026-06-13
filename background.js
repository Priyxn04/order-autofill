// Background service worker.
// Receives the order photo + catalog PDF, calls the Anthropic API with a
// vendor-neutral matching prompt, and returns structured {item, code, qty}
// rows. The API key lives in chrome.storage.local and is never bundled.

const MODEL = "claude-sonnet-4-6";

const SYSTEM_PROMPT = `You match items from an order list to product codes in a catalog.

You are given:
1. A photo of an order list (handwritten or printed; names may be abbreviated).
2. A product catalog (PDF) containing product names, codes, pack sizes, and categories.
3. An optional map of pinned items the user has locked to specific codes.

Rules:
- For each ordered item, return the single best-matching catalog product code.
- Prefer the PRIMARY product, never an accessory. If an item could match both a
  main product and a related accessory (e.g. a container vs. its lid, a device vs.
  its case), choose the primary product unless the order text clearly names the
  accessory.
- Honor pinned items exactly: if an item name appears in the pins map, use that code.
- If an item is genuinely ambiguous or has no good match, set code to "" and
  confidence to "low" so the user can resolve it.
- Quantities come from the order list; default to 1 if unclear.

Return ONLY valid JSON, no prose, no markdown fences:
{ "matches": [ { "item": "string", "code": "string", "qty": number, "confidence": "high|medium|low" } ] }`;

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type !== "MATCH_ITEMS") return;
  handleMatch(msg).then(sendResponse).catch((e) => sendResponse({ error: e.message }));
  return true; // async
});

async function handleMatch({ photoBase64, photoType, pdfBase64, pins }) {
  const { apiKey } = await chrome.storage.local.get(["apiKey"]);
  if (!apiKey) throw new Error("No API key set. Open Settings and save one.");

  const userContent = [
    { type: "image", source: { type: "base64", media_type: photoType || "image/jpeg", data: photoBase64 } },
    { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdfBase64 } },
    { type: "text", text: `Pinned items (use these codes exactly):\n${JSON.stringify(pins || {}, null, 2)}\n\nMatch every item on the order list to a catalog code.` },
  ];

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}
