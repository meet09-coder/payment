import { supabase, isSupabaseConfigured } from "./supabase-config.js";

const $ = (id) => document.getElementById(id);
const loginPanel = $("loginPanel");
const dashboardPanel = $("dashboardPanel");
const setupNotice = $("setupNotice");
const loginMessage = $("loginMessage");
const dashboardMessage = $("dashboardMessage");
let allRegistrations = [];

function message(node, text, kind = "") {
  node.textContent = text;
  node.className = "admin-message" + (kind ? " " + kind : "");
}

function showLogin(text = "") {
  loginPanel.hidden = false;
  dashboardPanel.hidden = true;
  if (text) message(loginMessage, text);
}

function showDashboard() {
  loginPanel.hidden = true;
  dashboardPanel.hidden = false;
}

function cell(text, strong = false, small = "") {
  const td = document.createElement("td");
  if (strong) {
    const b = document.createElement("strong");
    b.textContent = text || "—";
    td.append(b);
    if (small) {
      const note = document.createElement("small");
      note.textContent = small;
      td.append(note);
    }
  } else {
    td.textContent = text || "—";
    if (small) {
      const note = document.createElement("small");
      note.textContent = small;
      td.append(note);
    }
  }
  return td;
}

function selectControl(options, selectedValue, label) {
  const select = document.createElement("select");
  select.setAttribute("aria-label", label);
  for (const [value, text] of options) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = text;
    select.append(option);
  }
  select.value = selectedValue;
  return select;
}

const paymentOptions = [
  ["submitted", "Submitted"], ["verified", "Verified"],
  ["rejected", "Rejected"], ["refunded", "Refunded"]
];
const auctionOptions = [
  ["pending", "Pending"], ["selected", "Selected"], ["not_selected", "Not selected"]
];
const refundOptions = [
  ["not_due", "Not due"], ["pending", "Pending"], ["processed", "Processed"]
];

function visibleRegistrations() {
  const query = $("searchInput").value.trim().toLowerCase();
  const payment = $("paymentFilter").value;
  const auction = $("auctionFilter").value;
  return allRegistrations.filter((row) => {
    const matchesQuery = !query || [
      row.registration_code, row.player_name, row.phone, row.city,
      row.transaction_reference, row.cricket_role
    ].some((value) => String(value || "").toLowerCase().includes(query));
    return matchesQuery &&
      (!payment || row.payment_status === payment) &&
      (!auction || row.auction_status === auction);
  });
}

function renderStats() {
  $("totalCount").textContent = allRegistrations.length;
  $("submittedCount").textContent = allRegistrations.filter((r) => r.payment_status === "submitted").length;
  $("verifiedCount").textContent = allRegistrations.filter((r) => r.payment_status === "verified").length;
  $("refundCount").textContent = allRegistrations.filter((r) => r.refund_status === "pending").length;
  $("selectedCount").textContent = allRegistrations.filter((r) => r.auction_status === "selected").length;
}

function renderRows() {
  const body = $("registrationsBody");
  const rows = visibleRegistrations();
  body.replaceChildren();
  $("recordCount").textContent = rows.length + (rows.length === 1 ? " record" : " records");

  if (!rows.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 8;
    td.className = "empty-cell";
    td.textContent = "No registrations match these filters.";
    tr.append(td);
    body.append(tr);
    return;
  }

  for (const registration of rows) {
    const tr = document.createElement("tr");
    tr.append(cell(registration.player_name, true, registration.registration_code));
    tr.append(cell(registration.phone, false, registration.city));
    tr.append(cell(registration.transaction_reference));
    tr.append(cell("₹" + Number(registration.payment_amount).toFixed(0)));

    const paymentCell = document.createElement("td");
    const paymentSelect = selectControl(paymentOptions, registration.payment_status, "Payment status");
    paymentCell.append(paymentSelect);
    tr.append(paymentCell);

    const auctionCell = document.createElement("td");
    const auctionSelect = selectControl(auctionOptions, registration.auction_status, "Auction status");
    auctionCell.append(auctionSelect);
    tr.append(auctionCell);

    const refundCell = document.createElement("td");
    const refundSelect = selectControl(refundOptions, registration.refund_status, "Refund status");
    refundCell.append(refundSelect);
    tr.append(refundCell);

    const actionCell = document.createElement("td");
    const save = document.createElement("button");
    save.type = "button";
    save.className = "row-save";
    save.textContent = "Save";
    save.addEventListener("click", async () => {
      save.disabled = true;
      save.textContent = "Saving…";
      message(dashboardMessage, "");

      const nextPayment = paymentSelect.value;
      const nextAuction = auctionSelect.value;
      let nextRefund = refundSelect.value;

      // A verified player who is not selected becomes eligible for a refund.
      if (nextAuction === "not_selected" && nextPayment === "verified" && nextRefund === "not_due") {
        nextRefund = "pending";
        refundSelect.value = "pending";
      }
      if (nextPayment === "refunded") {
        nextRefund = "processed";
        refundSelect.value = "processed";
      }

      const { error } = await supabase
        .from("registrations")
        .update({
          payment_status: nextPayment,
          auction_status: nextAuction,
          refund_status: nextRefund
        })
        .eq("id", registration.id);

      save.disabled = false;
      save.textContent = "Save";
      if (error) {
        message(dashboardMessage, "Could not save " + registration.registration_code + ": " + error.message);
        return;
      }
      message(dashboardMessage, "Updated " + registration.registration_code + ".", "success");
      await loadRegistrations(false);
    });
    actionCell.append(save);
    tr.append(actionCell);
    body.append(tr);
  }
}

async function loadRegistrations(showNotice = true) {
  if (showNotice) message(dashboardMessage, "Loading registrations…");
  const { data, error } = await supabase
    .from("registrations")
    .select("id, registration_code, player_name, phone, city, cricket_role, payment_amount, transaction_reference, payment_status, auction_status, refund_status, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    message(dashboardMessage, "Could not load registrations: " + error.message);
    return;
  }
  allRegistrations = data || [];
  renderStats();
  renderRows();
  if (showNotice) message(dashboardMessage, "Registration list is up to date.", "success");
}

async function enterDashboard(user) {
  const { data: adminRecord, error } = await supabase
    .from("admin_users")
    .select("email, role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !adminRecord) {
    await supabase.auth.signOut();
    showLogin("This account is not on the Boundary XI admin list. Ask the project owner to add your user ID.");
    return;
  }
  $("adminIdentity").textContent = adminRecord.email + " · " + adminRecord.role;
  showDashboard();
  await loadRegistrations();
}

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) return;
  const form = event.currentTarget;
  const button = $("loginButton");
  const data = new FormData(form);
  button.disabled = true;
  button.textContent = "Signing in…";
  message(loginMessage, "");

  const { data: result, error } = await supabase.auth.signInWithPassword({
    email: String(data.get("email") || "").trim(),
    password: String(data.get("password") || "")
  });

  button.disabled = false;
  button.textContent = "Sign in →";
  if (error) {
    message(loginMessage, error.message);
    return;
  }
  await enterDashboard(result.user);
});

$("logoutButton").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    message(dashboardMessage, error.message);
    return;
  }
  allRegistrations = [];
  showLogin("You have signed out.");
});

$("refreshButton").addEventListener("click", () => loadRegistrations());
$("searchInput").addEventListener("input", renderRows);
$("paymentFilter").addEventListener("change", renderRows);
$("auctionFilter").addEventListener("change", renderRows);

$("exportButton").addEventListener("click", () => {
  const headers = ["Registration ID", "Player Name", "Phone", "City", "Role", "Payment Amount", "Transaction Reference", "Payment Status", "Auction Status", "Refund Status", "Created At"];
  const rows = visibleRegistrations().map((r) => [
    r.registration_code, r.player_name, r.phone, r.city, r.cricket_role,
    r.payment_amount, r.transaction_reference, r.payment_status,
    r.auction_status, r.refund_status, r.created_at
  ]);
  const escapeCsv = (value) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "boundary-xi-registrations.csv";
  a.click();
  URL.revokeObjectURL(url);
});

if (!isSupabaseConfigured) {
  setupNotice.hidden = false;
} else {
  loginPanel.hidden = false;
  const { data: sessionData, error } = await supabase.auth.getSession();
  if (error) {
    showLogin("Unable to check sign-in status: " + error.message);
  } else if (sessionData.session?.user) {
    await enterDashboard(sessionData.session.user);
  }
}
