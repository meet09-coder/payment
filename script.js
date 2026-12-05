// Shared page logic for the separate Boundary XI pages.
const CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycby98XB7BNGp1LVPs4d7Zd419gCOF_ZZq2t0gFrVO1TBo1186j-e-FzmbUJPuWed2FQJbg/exec",
  UPI_ID: "rajgormeet751@okicici",
  PAYMENT_AMOUNT: 500,
  STORAGE_KEY: "boundaryXIRegistration"
};

function readRegistration() {
  try { return JSON.parse(sessionStorage.getItem(CONFIG.STORAGE_KEY) || "null"); }
  catch { return null; }
}
function saveRegistration(data) {
  sessionStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(data));
}
function showError(id, message) {
  const element = document.getElementById(id);
  if (element) element.textContent = message;
}

const page = document.body.dataset.page;

if (page === "register") {
  const form = document.getElementById("registrationForm");
  const existing = readRegistration();
  if (existing) {
    Object.entries(existing).forEach(([key, value]) => {
      const field = form.elements.namedItem(key);
      if (field && typeof value === "string") field.value = value;
    });
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    saveRegistration(data);
    window.location.assign("payment.html");
  });
}

if (page === "payment") {
  const player = readRegistration();
  if (!player) {
    window.location.replace("register.html");
  } else {
    document.getElementById("summaryName").textContent = player.playerName || "Player";
    document.getElementById("summaryRole").textContent = player.role || "Player";
    document.getElementById("summaryPhone").textContent = player.phone || "—";
  }

  const copyButton = document.getElementById("copyUpi");
  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(CONFIG.UPI_ID);
      copyButton.textContent = "COPIED";
    } catch {
      copyButton.textContent = CONFIG.UPI_ID;
    }
  });

  const form = document.getElementById("paymentForm");
  const submitButton = document.getElementById("submitBtn");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity() || !player) return;
    const transactionId = String(new FormData(form).get("transactionId") || "").trim();
    if (!transactionId) {
      showError("paymentError", "Please enter your UPI transaction reference.");
      return;
    }

    const submission = {
      ...player,
      transactionId,
      paymentAmount: CONFIG.PAYMENT_AMOUNT,
      paymentStatus: "Unverified",
      auctionStatus: "Pending",
      refundStatus: "Pending"
    };

    submitButton.disabled = true;
    submitButton.textContent = "Submitting…";
    showError("paymentError", "");

    try {
      // Apps Script currently receives the POST in no-cors mode, so the browser
      // cannot read its response. Never label this as a verified or paid status.
      await fetch(CONFIG.APPS_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(submission)
      });
      saveRegistration({ ...submission, submittedAt: new Date().toISOString() });
      window.location.assign("thank-you.html");
    } catch (error) {
      showError("paymentError", "We could not send your registration. Check your connection and try again.");
      submitButton.disabled = false;
      submitButton.innerHTML = "Submit registration <b>→</b>";
    }
  });
}

if (page === "thanks") {
  const receipt = readRegistration();
  if (receipt) {
    document.getElementById("receiptName").textContent = receipt.playerName || "Player";
    document.getElementById("receiptUtr").textContent = receipt.transactionId || "—";
    document.getElementById("receiptRole").textContent = receipt.role || "—";
  } else {
    document.getElementById("receiptNote").textContent = "No registration details were found in this browser session. Please contact the organizers if you already submitted a form.";
  }
}
