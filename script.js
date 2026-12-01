// Add your deployed Google Apps Script URL (ending in /exec) before enabling live submissions.
const CONFIG = { APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycby98XB7BNGp1LVPs4d7Zd419gCOF_ZZq2t0gFrVO1TBo1186j-e-FzmbUJPuWed2FQJbg/exec" };
const form = document.getElementById("registrationForm");
const statusBox = document.getElementById("statusMessage");
const submitBtn = document.getElementById("submitBtn");
function status(message, kind) { statusBox.textContent = message; statusBox.className = `status-message visible ${kind}`; }
document.getElementById("copyUpi").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText("rajgormeet751@okicici"); status("UPI ID copied. Pay, then enter your transaction reference.", "success"); }
  catch { status("UPI ID: rajgormeet751@okicici", "success"); }
});
form.addEventListener("submit", async (event) => {
  event.preventDefault(); if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  data.paymentAmount = 500; data.paymentStatus = "Unverified";
  if (!CONFIG.APPS_SCRIPT_URL) { status("Backend is not connected yet. Your details were not sent or saved. Configure the Apps Script URL before launch.", "error"); return; }
  submitBtn.disabled = true; submitBtn.textContent = "Submitting…";
  try {
    await fetch(CONFIG.APPS_SCRIPT_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data) });
    status("Submission sent, but this browser mode cannot verify the Sheet response. Keep your transaction reference for organizer follow-up.", "success"); form.reset();
  } catch (error) { status("Could not submit. Check your connection or contact the organizer.", "error"); }
  finally { submitBtn.disabled = false; submitBtn.textContent = "Submit registration →"; }
});
