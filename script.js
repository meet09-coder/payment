// Cricket Auction registration flow
// Payment is NOT marked paid here. The organizer must verify it through a trusted source.
const CONFIG = {
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycby98XB7BNGp1LVPs4d7Zd419gCOF_ZZq2t0gFrVO1TBo1186j-e-FzmbUJPuWed2FQJbg/exec",
  UPI_ID: "rajgormeet751@okicici",
  PAYMENT_AMOUNT: 500,
  MAX_SCREENSHOT_BYTES: 5 * 1024 * 1024
};

const screens = {
  home: document.getElementById("homeScreen"),
  register: document.getElementById("registerScreen"),
  payment: document.getElementById("paymentScreen"),
  thanks: document.getElementById("thanksScreen")
};
const progress = { home: 0, register: 1, payment: 2, thanks: 3 };
const progressFill = document.getElementById("progressFill");
const form = document.getElementById("registrationForm");
const paymentForm = document.getElementById("paymentForm");
const submitBtn = document.getElementById("submitBtn");
const paymentStatus = document.getElementById("paymentStatus");
let playerData = null;

function goTo(screenName) {
  if (!screens[screenName]) return;
  Object.entries(screens).forEach(([name, element]) => element.classList.toggle("active", name === screenName));
  document.querySelectorAll(".progress-step").forEach(step => {
    const current = progress[screenName];
    const stepNumber = progress[step.dataset.step];
    step.classList.toggle("active", stepNumber === current);
    step.classList.toggle("done", stepNumber < current);
  });
  progressFill.style.width = (progress[screenName] / 3 * 100) + "%";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", event => {
    event.preventDefault();
    goTo(button.dataset.go);
  });
});

function showPaymentMessage(message, type = "success") {
  paymentStatus.textContent = message;
  paymentStatus.className = "inline-message visible " + type;
}

function updateSummary() {
  if (!playerData) return;
  document.getElementById("summaryName").textContent = playerData.playerName;
  document.getElementById("summaryRole").textContent = playerData.role;
  document.getElementById("summaryPhone").textContent = playerData.phone;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  playerData = Object.fromEntries(new FormData(form).entries());
  updateSummary();
  goTo("payment");
});

document.getElementById("editProfile").addEventListener("click", () => goTo("register"));

document.getElementById("copyUpi").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(CONFIG.UPI_ID);
    showPaymentMessage("UPI ID copied. Pay ₹500, then enter your transaction reference below.");
  } catch {
    showPaymentMessage("Copy unavailable. UPI ID: " + CONFIG.UPI_ID, "error");
  }
});

document.getElementById("paymentScreenshot").addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  const label = document.getElementById("fileName");
  if (!file) { label.textContent = "JPG, PNG or WEBP · MAX 5 MB"; return; }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    event.target.value = "";
    label.textContent = "Unsupported file. Choose a JPG, PNG or WEBP image.";
    showPaymentMessage("Please choose a JPG, PNG or WEBP screenshot.", "error");
    return;
  }
  if (file.size > CONFIG.MAX_SCREENSHOT_BYTES) {
    event.target.value = "";
    label.textContent = "File is larger than 5 MB. Choose a smaller image.";
    showPaymentMessage("Screenshot must be 5 MB or smaller.", "error");
    return;
  }
  label.textContent = file.name;
  showPaymentMessage("Screenshot selected. It will be attached to this submission only when the backend supports secure file uploads.");
});

paymentForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!paymentForm.reportValidity() || !playerData) return;

  const proof = new FormData(paymentForm);
  const transactionId = String(proof.get("transactionId") || "").trim();
  if (!transactionId) {
    showPaymentMessage("Enter your UPI transaction reference to continue.", "error");
    return;
  }

  const data = {
    ...playerData,
    transactionId,
    paymentAmount: CONFIG.PAYMENT_AMOUNT,
    paymentStatus: "Unverified",
    auctionStatus: "Pending",
    refundStatus: "Pending"
  };

  if (!CONFIG.APPS_SCRIPT_URL) {
    showPaymentMessage("Registration backend is not configured. Your details have not been sent.", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = "Submitting…";
  showPaymentMessage("Sending your registration details…");

  try {
    // GitHub Pages static frontend + Apps Script no-cors mode cannot read the server response.
    // We therefore say "submitted for verification", never "payment confirmed".
    await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data)
    });

    document.getElementById("receiptName").textContent = playerData.playerName;
    document.getElementById("receiptUtr").textContent = transactionId;
    document.getElementById("receiptRole").textContent = playerData.role;
    paymentForm.reset();
    document.getElementById("fileName").textContent = "JPG, PNG or WEBP · MAX 5 MB";
    goTo("thanks");
  } catch (error) {
    showPaymentMessage("We could not send your registration. Please check your internet connection and try again.", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = "Submit registration <span>→</span>";
  }
});

goTo("home");
