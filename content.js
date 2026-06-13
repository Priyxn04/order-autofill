// Content script: fills a B2B "quick order" form with {code, qty} rows.
//
// Portals vary, so selectors are configurable below. The defaults target a
// common pattern: repeated rows each containing a SKU/code text input and a
// quantity input, plus an "add row" control when more rows are needed.

(function () {
  if (window.__orderAutofillLoaded) return;
  window.__orderAutofillLoaded = true;

  // --- Configure these to match your portal's markup ----------------------
  const SELECTORS = {
    codeInput: 'input[placeholder="SKU"], input[name*="sku" i], input[name*="code" i]',
    qtyInput: 'input[name*="qty" i], input[name*="quantity" i], input[type="number"]',
    addRowButton: 'button[aria-label*="add" i], .add-row, button.add-line',
    row: 'tr, .order-row, .line-item',
  };
  // ------------------------------------------------------------------------

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "AUTOFILL") fill(msg.rows);
  });

  async function fill(rows) {
    for (let i = 0; i < rows.length; i++) {
      await ensureRow(i);
      const codeInputs = document.querySelectorAll(SELECTORS.codeInput);
      const qtyInputs = document.querySelectorAll(SELECTORS.qtyInput);
      if (codeInputs[i]) setValue(codeInputs[i], rows[i].code);
      if (qtyInputs[i]) setValue(qtyInputs[i], String(rows[i].qty));
      await wait(120);
    }
  }

  async function ensureRow(index) {
    const existing = document.querySelectorAll(SELECTORS.codeInput).length;
    if (index < existing) return;
    const addBtn = document.querySelector(SELECTORS.addRowButton);
    if (addBtn) {
      addBtn.click();
      await wait(150);
    }
  }

  // Set a value in a way React/Vue controlled inputs will register.
  function setValue(el, value) {
    const proto = Object.getPrototypeOf(el);
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
})();
