import { supabase, isSupabaseConfigured } from "./supabase-config.js";

const CONFIG = {
  UPI_ID: "rajgormeet751@okicici",
  PAYMENT_AMOUNT: 500,
  SESSION_KEY: "boundaryXIProfileV4",
  LOCAL_KEY: "boundaryXIProfileV4Backup",
  EXPIRES_MS: 12 * 60 * 60 * 1000
};

function setStoredProfile(data) {
  const payload = { ...data, savedAt: Date.now() };
  const json = JSON.stringify(payload);
  let stored = false;

  try {
    window.sessionStorage.setItem(CONFIG.SESSION_KEY, json);
    stored = true;
  } catch {}
  try {
    window.localStorage.setItem(CONFIG.LOCAL_KEY, json);
    stored = true;
  } catch {}

  return stored;
}

function getStoredProfile() {
  const stores = [];
  try { stores.push([window.sessionStorage, CONFIG.SESSION_KEY]); } catch {}
  try { stores.push([window.localStorage, CONFIG.LOCAL_KEY]); } catch {}

  for (const [storage, key] of stores) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object" || !data.playerName) continue;
      if (data.savedAt && Date.now() - data.savedAt > CONFIG.EXPIRES_MS) continue;
      return data;
    } catch {}
  }
  return null;
}

function showFormMessage(id, message, kind = "error") {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = message;
  node.className = "form-message visible " + kind;
}

const page = document.body.dataset.page;

if (page === "register") {
  const form = document.getElementById("registrationForm");
  const saved = getStoredProfile();

  if (saved) {
    for (const [name, value] of Object.entries(saved)) {
      const field = form.elements.namedItem(name);
      if (field && typeof value === "string") field.value = value;
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const profile = Object.fromEntries(new FormData(form).entries());
    if (!setStoredProfile(profile)) {
      showFormMessage("formError", "Your browser blocked local storage. Please allow site data for this website and try again.");
      return;
    }

    // Keep navigation relative to the GitHub Pages project path.
    window.location.assign(new URL("./payment.html", window.location.href).toString());
  });
}

if (page === "payment") {
  const profile = getStoredProfile();
  const missing = document.getElementById("missingProfile");
  const form = document.getElementById("paymentForm");
  const submit = document.getElementById("submitBtn");

  if (!profile) {
    // Do not silently bounce the visitor back to registration.
    missing.hidden = false;
    form.querySelectorAll("input,button").forEach(control => { control.disabled = true; });
  } else {
    document.getElementById("summaryName").textContent = profile.playerName || "Player";
    document.getElementById("summaryRole").textContent = profile.role || "Player";
    document.getElementById("summaryPhone").textContent = profile.phone || "—";
  }

  document.getElementById("copyUpi").addEventListener("click", async () => {
    const button = document.getElementById("copyUpi");
    try {
      await navigator.clipboard.writeText(CONFIG.UPI_ID);
      button.textContent = "COPIED";
    } catch {
      button.textContent = CONFIG.UPI_ID;
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!profile || !form.reportValidity()) return;

    if (!isSupabaseConfigured || !supabase) {
      showFormMessage("paymentError", "The registration database is not configured yet. Please contact the organisers before submitting.");
      return;
    }

    const transactionId = String(new FormData(form).get("transactionId") || "").trim();
    if (transactionId.length < 6) {
      showFormMessage("paymentError", "Please enter the complete UPI transaction reference (at least 6 characters).");
      return;
    }

    submit.disabled = true;
    submit.textContent = "Submitting...";
    showFormMessage("paymentError", "Saving your registration securely...", "success");

    try {
      // The database supplies the registration code and initial statuses.
      // A player-submitted UTR is only a reference, never proof of payment.
      const { data, error } = await supabase
        .from("registrations")
        .insert({
          player_name: String(profile.playerName || "").trim(),
          phone: String(profile.phone || "").trim(),
          email: String(profile.email || "").trim() || null,
          city: String(profile.city || "").trim(),
          age: Number(profile.age),
          cricket_role: profile.role,
          batting_style: profile.battingStyle,
          bowling_style: profile.bowlingStyle,
          transaction_reference: transactionId
        })
        .select("registration_code")
        .single();

      if (error) {
        if (error.code === "23505") {
          throw new Error("This UPI transaction reference has already been submitted. Check the reference or contact the organisers.");
        }
        throw new Error(error.message || "The database could not save your registration.");
      }

      const registrationCode = data?.registration_code || "";
      setStoredProfile({
        ...profile,
        transactionId,
        registrationCode,
        paymentAmount: CONFIG.PAYMENT_AMOUNT,
        paymentStatus: "submitted",
        submittedAt: Date.now()
      });

      const next = new URL("./thank-you.html", window.location.href);
      if (registrationCode) next.searchParams.set("registration", registrationCode);
      window.location.assign(next.toString());
    } catch (error) {
      showFormMessage(
        "paymentError",
        error instanceof Error
          ? error.message
          : "We couldn't save your registration. Check your connection and try again."
      );
      submit.disabled = false;
      submit.innerHTML = "Submit player registration <b>→</b>";
    }
  });
}

if (page === "thanks") {
  const receipt = getStoredProfile();
  const params = new URLSearchParams(window.location.search);
  const registrationCode = params.get("registration") || receipt?.registrationCode || "";

  if (receipt && receipt.playerName) {
    document.getElementById("receiptName").textContent = receipt.playerName;
    document.getElementById("receiptUtr").textContent = receipt.transactionId || "—";
    document.getElementById("receiptRole").textContent = receipt.role || "—";
  } else {
    showFormMessage("receiptNote", "Receipt details are unavailable in this browser. Please contact the organisers if you already submitted.");
  }

  const registrationNode = document.getElementById("receiptRegistrationCode");
  if (registrationNode && registrationCode) {
    registrationNode.textContent = registrationCode;
  }
}
