
// ======================================
// REGNOVA BANK 2.0 - MAIN JAVASCRIPT
// ======================================

const $ = id => document.getElementById(id);

function readStore(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function saveStore(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

const savedBalance = localStorage.getItem("regnova_balance");
let balance = savedBalance === null ? 10000 : Number(savedBalance);
if (!Number.isFinite(balance) || balance < 0) balance = 10000;

let pin = localStorage.getItem("regnova_pin") || "1234";
let transactions = readStore("regnova_transactions", []);
let notifications = readStore("regnova_notifications", []);
let beneficiaries = readStore("regnova_beneficiaries", []);
let goals = readStore("regnova_goals", []);
let loginHistory = readStore("regnova_login_history", []);
let cardFrozen = readStore("regnova_card_frozen", false);

let failedAttempts = 0;
let lockedUntil = 0;
let toastTimer;

function persist() {
  localStorage.setItem("regnova_balance", String(balance));
  localStorage.setItem("regnova_pin", pin);
  saveStore("regnova_transactions", transactions);
  saveStore("regnova_notifications", notifications);
  saveStore("regnova_beneficiaries", beneficiaries);
  saveStore("regnova_goals", goals);
  saveStore("regnova_login_history", loginHistory);
  saveStore("regnova_card_frozen", cardFrozen);
}

function money(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || "") :
    date.toLocaleString("en-IN", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
}

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

function addNotification(title, message) {
  notifications.unshift({
    id: makeId(),
    title,
    message,
    date: new Date().toISOString(),
    read: false
  });
  notifications = notifications.slice(0, 100);
  saveStore("regnova_notifications", notifications);
  renderNotifications();
  updateNotificationCount();
}

function addTransaction(type, amount, details) {
  const transaction = {
    id: makeId(),
    type,
    amount: Number(amount),
    details,
    date: new Date().toISOString()
  };

  transactions.unshift(transaction);
  persist();

  addNotification(
    type === "Credit" ? "Money Credited" : "Money Debited",
    `${money(amount)} - ${details}`
  );

  updateDashboard();
  renderTransactions();
  renderAnalytics();
  return transaction;
}

// ======================================
// LOGIN AND LOGOUT
// ======================================

function login() {
  if (Date.now() < lockedUntil) {
    const seconds = Math.ceil((lockedUntil - Date.now()) / 1000);
    $("loginError").textContent = `Account access temporarily locked. Try again in ${seconds} seconds.`;
    return;
  }

  const entered = $("pinInput").value.trim();

  if (entered === pin) {
    failedAttempts = 0;
    $("loginError").textContent = "";
    $("loginScreen").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("pinInput").value = "";

    loginHistory.unshift({
      date: new Date().toISOString(),
      status: "Successful login"
    });
    loginHistory = loginHistory.slice(0, 20);
    saveStore("regnova_login_history", loginHistory);

    addNotification("Account Login", "Your account was opened in this browser.");
    updateDashboard();
    renderSecurity();
    showPage("dashboard");
    showToast("Welcome to REGNOVA BANK");
  } else {
    failedAttempts++;
    $("loginError").textContent = "Incorrect PIN. Please try again.";

    loginHistory.unshift({
      date: new Date().toISOString(),
      status: "Unsuccessful login"
    });
    loginHistory = loginHistory.slice(0, 20);
    saveStore("regnova_login_history", loginHistory);

    if (failedAttempts >= 5) {
      lockedUntil = Date.now() + 30000;
      failedAttempts = 0;
      $("loginError").textContent = "Too many attempts. Access locked for 30 seconds.";
    }
  }
}

function logout() {
  $("app").classList.add("hidden");
  $("loginScreen").classList.remove("hidden");
  $("pinInput").value = "";
  $("loginError").textContent = "";
}

// ======================================
// PAGE NAVIGATION
// ======================================

const pageTitles = {
  dashboard: "Dashboard",
  transactions: "Transactions",
  transfer: "Fund Transfer",
  deposit: "Deposit",
  withdraw: "Withdraw",
  analytics: "Financial Analytics",
  card: "Virtual ATM Card",
  notifications: "Notification Centre",
  statements: "Account Statements",
  savings: "Savings Goals",
  beneficiaries: "Beneficiaries",
  profile: "My Profile",
  security: "Security Centre",
  settings: "Settings"
};

function showPage(pageId, button) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active-page");
  });

  const target = $(pageId);
  if (!target) return;
  target.classList.add("active-page");

  document.querySelectorAll(".nav-btn").forEach(btn => btn.classList.remove("active"));
  if (button) button.classList.add("active");
  else {
    const matching = [...document.querySelectorAll(".nav-btn")]
      .find(btn => btn.getAttribute("onclick")?.includes(`'${pageId}'`));
    if (matching) matching.classList.add("active");
  }

  $("pageTitle").textContent = pageTitles[pageId] || pageId;

  if (pageId === "analytics") renderAnalytics();
  if (pageId === "notifications") {
    notifications.forEach(item => item.read = true);
    saveStore("regnova_notifications", notifications);
    renderNotifications();
    updateNotificationCount();
  }
  if (pageId === "savings") renderSavingsGoals();
  if (pageId === "beneficiaries") renderBeneficiaries();
  if (pageId === "transfer") loadTransferBeneficiaries();
  if (pageId === "security") renderSecurity();
  if (pageId === "card") renderCard();
}

// ======================================
// DASHBOARD
// ======================================

function updateDashboard() {
  $("balance").textContent = money(balance);
  $("transactionCount").textContent = transactions.length;

  const income = transactions
    .filter(t => t.type === "Credit")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const expense = transactions
    .filter(t => t.type === "Debit")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  $("dashboardIncome").textContent = money(income);
  $("dashboardExpense").textContent = money(expense);

  renderRecentTransactions();
  renderDashboardSavings();
  updateNotificationCount();
}

function transactionHTML(t) {
  if (!t.id) t.id = makeId();

  const isCredit = t.type === "Credit";
  return `
    <div class="transaction-row">
      <div class="transaction-info">
        <strong>${escapeHTML(t.details)}</strong>
        <small>${escapeHTML(formatDate(t.date))}</small>
      </div>
      <span class="${isCredit ? "credit" : "debit"}">
        ${isCredit ? "+" : "-"}${money(t.amount)}
      </span>
      <button class="small-action" onclick="printReceipt('${escapeHTML(t.id)}')">Receipt</button>
    </div>`;
}

function renderRecentTransactions() {
  const area = $("recentTransactions");
  if (!area) return;
  area.innerHTML = transactions.length
    ? transactions.slice(0, 5).map(transactionHTML).join("")
    : '<p class="empty-message">No transactions yet.</p>';
}

function renderTransactions() {
  const area = $("allTransactions");
  if (!area) return;

  const search = ($("searchTransaction")?.value || "").toLowerCase();
  const filtered = transactions.filter(t =>
    `${t.details} ${t.type} ${t.amount}`.toLowerCase().includes(search)
  );

  area.innerHTML = filtered.length
    ? filtered.map(transactionHTML).join("")
    : '<p class="empty-message">No matching transactions found.</p>';

  persist();
}

// ======================================
// DEPOSIT
// ======================================

function depositMoney() {
  const amount = Number($("depositAmount").value);

  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    showToast("Enter a valid deposit amount.");
    return;
  }

  balance += amount;
  addTransaction("Credit", amount, "Cash Deposit");
  $("depositAmount").value = "";
  showToast("Deposit completed successfully.");
}

// ======================================
// WITHDRAWAL
// ======================================

function withdrawMoney() {
  const amount = Number($("withdrawAmount").value);

  if (cardFrozen) {
    showToast("Your virtual card is frozen. Unfreeze it first.");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0 || amount > 50000) {
    showToast("Enter a valid amount up to ₹50,000.");
    return;
  }

  if (amount > balance) {
    showToast("Insufficient account balance.");
    return;
  }

  balance -= amount;
  addTransaction("Debit", amount, "ATM Cash Withdrawal");
  $("withdrawAmount").value = "";
  showToast("Withdrawal completed successfully.");
}

// ======================================
// FUND TRANSFER
// ======================================

function loadTransferBeneficiaries() {
  const select = $("transferBeneficiary");
  if (!select) return;

  select.innerHTML = '<option value="">Choose beneficiary (optional)</option>' +
    beneficiaries.map(b =>
      `<option value="${escapeHTML(b.id)}">${escapeHTML(b.name)} - ${escapeHTML(b.account)}</option>`
    ).join("");

  select.onchange = function () {
    const selected = beneficiaries.find(b => b.id === this.value);
    if (selected) {
      $("beneficiary").value = selected.name;
      $("accountReference").value = selected.account;
    }
  };
}

function transferMoney() {
  const name = $("beneficiary").value.trim();
  const account = $("accountReference").value.trim();
  const amount = Number($("transferAmount").value);

  if (!name || !account) {
    showToast("Enter beneficiary name and account reference.");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    showToast("Enter a valid transfer amount up to ₹1,00,000.");
    return;
  }

  if (amount > balance) {
    showToast("Insufficient account balance.");
    return;
  }

  if (!confirm(`Transfer ${money(amount)} to ${name}?`)) return;

  balance -= amount;
  addTransaction("Debit", amount, `Fund Transfer to ${name} (${account})`);

  $("beneficiary").value = "";
  $("accountReference").value = "";
  $("transferAmount").value = "";
  $("transferBeneficiary").value = "";

  showToast("Transfer completed successfully.");
}

// ======================================
// FINANCIAL ANALYTICS
// ======================================

function renderAnalytics() {
  const income = transactions.filter(t => t.type === "Credit")
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const expense = transactions.filter(t => t.type === "Debit")
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  $("totalIncome").textContent = money(income);
  $("totalExpense").textContent = money(expense);
  $("netActivity").textContent = money(income - expense);

  const months = [];
  const now = new Date();

  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      year: d.getFullYear(),
      month: d.getMonth(),
      label: d.toLocaleString("en-IN", { month: "short" }),
      income: 0,
      expense: 0
    });
  }

  transactions.forEach(t => {
    const d = new Date(t.date);
    if (Number.isNaN(d.getTime())) return;
    const m = months.find(x => x.year === d.getFullYear() && x.month === d.getMonth());
    if (!m) return;
    if (t.type === "Credit") m.income += Number(t.amount);
    else m.expense += Number(t.amount);
  });

  const max = Math.max(1, ...months.flatMap(m => [m.income, m.expense]));

  $("analyticsChart").innerHTML =
    `<div class="chart-legend"><span class="dot" style="background:#64dfae"></span>Income
     <span class="dot" style="background:#ff777e"></span>Expenses</div>` +
    months.map(m => `
      <div class="chart-month">
        <div class="chart-bars">
          <div class="chart-bar income-bar" title="Income ${money(m.income)}"
            style="height:${Math.max(3, m.income / max * 150)}px"></div>
          <div class="chart-bar expense-bar" title="Expenses ${money(m.expense)}"
            style="height:${Math.max(3, m.expense / max * 150)}px"></div>
        </div>
        <small>${m.label}</small>
      </div>`).join("");

  const categories = {};
  transactions.filter(t => t.type === "Debit").forEach(t => {
    let category = "Other";
    if (t.details.includes("Transfer")) category = "Transfers";
    else if (t.details.includes("ATM")) category = "ATM Withdrawals";
    else if (t.details.includes("Savings Goal")) category = "Savings Contributions";
    categories[category] = (categories[category] || 0) + Number(t.amount);
  });

  $("spendingSummary").innerHTML = Object.keys(categories).length
    ? Object.entries(categories).map(([name, amount]) =>
      `<div class="profile-row"><span>${escapeHTML(name)}</span><strong>${money(amount)}</strong></div>`
    ).join("")
    : '<p class="empty-message">No expenses recorded yet.</p>';
}

// ======================================
// VIRTUAL CARD
// ======================================

function toggleCard() {
  cardFrozen = !cardFrozen;
  saveStore("regnova_card_frozen", cardFrozen);
  renderCard();
  renderSecurity();
  addNotification(
    cardFrozen ? "Card Frozen" : "Card Activated",
    cardFrozen ? "Your simulated virtual card has been frozen." : "Your simulated virtual card is active."
  );
  showToast(cardFrozen ? "Card frozen." : "Card activated.");
}

function renderCard() {
  $("cardStatus").textContent = cardFrozen ? "● CARD FROZEN" : "● CARD ACTIVE";
  $("cardStatus").style.color = cardFrozen ? "#ff777e" : "#56d6a0";
  $("cardToggle").textContent = cardFrozen ? "Unfreeze Card" : "Freeze Card";
}

// ======================================
// NOTIFICATIONS
// ======================================

function updateNotificationCount() {
  const count = notifications.filter(n => !n.read).length;
  $("notificationCount").textContent = count ? count : "";
}

function renderNotifications() {
  const area = $("notificationList");
  if (!area) return;

  area.innerHTML = notifications.length
    ? notifications.map(n => `
      <div class="notification-item">
        <span class="notification-symbol">♧</span>
        <div>
          <strong>${escapeHTML(n.title)}</strong>
          <p>${escapeHTML(n.message)}</p>
          <small>${escapeHTML(formatDate(n.date))}</small>
        </div>
      </div>`).join("")
    : '<p class="empty-message">No notifications available.</p>';
}

function clearNotifications() {
  if (!confirm("Clear all notifications?")) return;
  notifications = [];
  saveStore("regnova_notifications", notifications);
  renderNotifications();
  updateNotificationCount();
  showToast("Notifications cleared.");
}

// ======================================
// STATEMENTS AND CSV
// ======================================

function generateStatement() {
  const from = $("statementFrom").value;
  const to = $("statementTo").value;

  if (from && to && from > to) {
    showToast("The From Date must be before the To Date.");
    return;
  }

  const filtered = transactions.filter(t => {
    const d = new Date(t.date);
    if (Number.isNaN(d.getTime())) return false;
    const day = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    return (!from || day >= from) && (!to || day <= to);
  });

  const credits = filtered.filter(t => t.type === "Credit")
    .reduce((s,t) => s + Number(t.amount), 0);
  const debits = filtered.filter(t => t.type === "Debit")
    .reduce((s,t) => s + Number(t.amount), 0);

  $("statementPreview").innerHTML = `
    <div class="statement-header">
      <h2>♛ REGNOVA BANK</h2>
      <p>ACCOUNT STATEMENT</p>
      <p>Account Holder: Madhurasree R</p>
      <p>Account Reference: •••• 4829</p>
      <p>Period: ${escapeHTML(from || "Beginning")} to ${escapeHTML(to || "Today")}</p>
    </div>
    <div class="profile-row"><span>Total Credits</span><strong>${money(credits)}</strong></div>
    <div class="profile-row"><span>Total Debits</span><strong>${money(debits)}</strong></div>
    <div class="profile-row"><span>Current Account Balance</span><strong>${money(balance)}</strong></div>
    <h3>Transaction Details</h3>
    <div class="statement-table">
      ${filtered.length ? filtered.map(t => `
        <div class="profile-row">
          <span>${escapeHTML(formatDate(t.date))}<br>${escapeHTML(t.details)}</span>
          <strong>${t.type === "Credit" ? "+" : "-"}${money(t.amount)}</strong>
        </div>`).join("") : "<p>No transactions found for this period.</p>"}
    </div>
    <button class="primary-btn no-print" onclick="printStatement()">Print / Save as PDF</button>
  `;

  showToast("Statement generated.");
}

function printStatement() {
  document.body.classList.remove("printing-receipt");
  document.body.classList.add("printing-statement");
  window.print();
  setTimeout(() => document.body.classList.remove("printing-statement"), 1000);
}

function downloadStatement() {
  const rows = [["Date", "Type", "Details", "Amount"]];
  transactions.forEach(t => rows.push([
    formatDate(t.date), t.type, t.details, t.amount
  ]));

  const csv = rows.map(row =>
    row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")
  ).join("\n");

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "REGNOVA_Account_Statement.csv";
  link.click();
  URL.revokeObjectURL(url);
}

// ======================================
// RECEIPT PRINTING
// ======================================

function printReceipt(id) {
  const t = transactions.find(item => item.id === id);
  if (!t) {
    showToast("Receipt not found.");
    return;
  }

  $("receiptPrint").innerHTML = `
    <div style="font-family:Arial;color:#111;max-width:500px;margin:auto">
      <h2 style="text-align:center">♛ REGNOVA BANK</h2>
      <p style="text-align:center">TRANSACTION RECEIPT</p>
      <hr>
      <p><b>Account Holder:</b> Madhurasree R</p>
      <p><b>Account Reference:</b> •••• 4829</p>
      <p><b>Transaction ID:</b> ${escapeHTML(t.id)}</p>
      <p><b>Date:</b> ${escapeHTML(formatDate(t.date))}</p>
      <p><b>Type:</b> ${escapeHTML(t.type)}</p>
      <p><b>Description:</b> ${escapeHTML(t.details)}</p>
      <h2 style="text-align:center">${t.type === "Credit" ? "+" : "-"}${money(t.amount)}</h2>
      <hr>
      <p><b>Current Balance:</b> ${money(balance)}</p>
      <p style="text-align:center">Thank you for choosing REGNOVA BANK.</p>
      <p style="text-align:center;font-size:11px">Computer generated receipt – simulation</p>
    </div>`;

  document.body.classList.remove("printing-statement");
  document.body.classList.add("printing-receipt");
  window.print();
  setTimeout(() => document.body.classList.remove("printing-receipt"), 1000);
}

// ======================================
// SAVINGS GOALS
// ======================================

function addSavingsGoal() {
  const name = $("goalName").value.trim();
  const target = Number($("goalTarget").value);
  const saved = Number($("goalSaved").value || 0);

  if (!name || !Number.isFinite(target) || target <= 0 ||
      !Number.isFinite(saved) || saved < 0 || saved > target) {
    showToast("Enter valid savings goal details.");
    return;
  }

  goals.push({
    id: makeId(),
    name,
    target,
    saved,
    created: new Date().toISOString()
  });

  saveStore("regnova_goals", goals);
  $("goalName").value = "";
  $("goalTarget").value = "";
  $("goalSaved").value = "0";
  renderSavingsGoals();
  renderDashboardSavings();
  showToast("Savings goal created.");
}

function renderSavingsGoals() {
  $("savingsList").innerHTML = goals.length ? goals.map(g => {
    const percent = Math.min(100, Math.round(g.saved / g.target * 100));
    return `
      <div class="goal-item">
        <div class="goal-head">
          <strong>${escapeHTML(g.name)}</strong>
          <small>${percent}% complete</small>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div>
        <p class="muted">${money(g.saved)} saved of ${money(g.target)}</p>
        <div class="goal-actions">
          <button class="small-action" onclick="contributeToGoal('${escapeHTML(g.id)}')">Add Savings</button>
          <button class="small-action" onclick="deleteSavingsGoal('${escapeHTML(g.id)}')">Delete</button>
        </div>
      </div>`;
  }).join("") : '<p class="empty-message">No savings goals created yet.</p>';
}

function renderDashboardSavings() {
  const area = $("dashboardSavings");
  if (!area) return;
  area.innerHTML = goals.length ? goals.slice(0, 3).map(g => {
    const percent = Math.min(100, Math.round(g.saved / g.target * 100));
    return `<div class="goal-item">
      <div class="goal-head"><strong>${escapeHTML(g.name)}</strong><small>${percent}%</small></div>
      <div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div>
      <small class="muted">${money(g.saved)} / ${money(g.target)}</small>
    </div>`;
  }).join("") : '<p class="empty-message">Create a savings goal to track your progress.</p>';
}

function contributeToGoal(id) {
  const goal = goals.find(g => g.id === id);
  if (!goal) return;

  const remaining = goal.target - goal.saved;
  if (remaining <= 0) {
    showToast("This savings goal is already complete.");
    return;
  }

  const amount = Number(prompt(`Enter contribution amount. Remaining target: ${money(remaining)}`));
  if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) {
    showToast("Enter a valid contribution amount.");
    return;
  }
  if (amount > balance) {
    showToast("Insufficient account balance.");
    return;
  }

  balance -= amount;
  goal.saved += amount;
  saveStore("regnova_goals", goals);
  addTransaction("Debit", amount, `Savings Goal: ${goal.name}`);
  renderSavingsGoals();
  renderDashboardSavings();
  showToast("Savings contribution added.");
}

function deleteSavingsGoal(id) {
  if (!confirm("Delete this savings goal?")) return;
  goals = goals.filter(g => g.id !== id);
  saveStore("regnova_goals", goals);
  renderSavingsGoals();
  renderDashboardSavings();
  showToast("Savings goal deleted.");
}

// ======================================
// BENEFICIARY MANAGEMENT
// ======================================

function addBeneficiary() {
  const name = $("newBeneficiaryName").value.trim();
  const account = $("newBeneficiaryAccount").value.trim();

  if (!name || !account) {
    showToast("Enter beneficiary name and account reference.");
    return;
  }

  if (beneficiaries.some(b => b.account.toLowerCase() === account.toLowerCase())) {
    showToast("This account reference is already saved.");
    return;
  }

  beneficiaries.push({ id: makeId(), name, account });
  saveStore("regnova_beneficiaries", beneficiaries);

  $("newBeneficiaryName").value = "";
  $("newBeneficiaryAccount").value = "";

  renderBeneficiaries();
  loadTransferBeneficiaries();
  showToast("Beneficiary added successfully.");
}

function renderBeneficiaries() {
  $("beneficiaryList").innerHTML = beneficiaries.length
    ? beneficiaries.map(b => `
      <div class="beneficiary-item">
        <div>
          <strong>${escapeHTML(b.name)}</strong>
          <small class="muted">Account: ${escapeHTML(b.account)}</small>
        </div>
        <button class="small-action" onclick="deleteBeneficiary('${escapeHTML(b.id)}')">Delete</button>
      </div>`).join("")
    : '<p class="empty-message">No beneficiaries saved.</p>';
}

function deleteBeneficiary(id) {
  if (!confirm("Delete this beneficiary?")) return;
  beneficiaries = beneficiaries.filter(b => b.id !== id);
  saveStore("regnova_beneficiaries", beneficiaries);
  renderBeneficiaries();
  loadTransferBeneficiaries();
  showToast("Beneficiary deleted.");
}

// ======================================
// SECURITY CENTRE
// ======================================

function renderSecurity() {
  $("securityCardStatus").innerHTML = `
    <div class="profile-row">
      <span>Virtual Card Status</span>
      <strong style="color:${cardFrozen ? "#ff777e" : "#56d6a0"}">
        ${cardFrozen ? "Frozen" : "Active"}
      </strong>
    </div>`;

  $("loginHistory").innerHTML = loginHistory.length
    ? loginHistory.slice(0, 10).map(item => `
      <div class="login-history-item">
        <span>${escapeHTML(item.status)}</span>
        <small>${escapeHTML(formatDate(item.date))}</small>
      </div>`).join("")
    : '<p class="empty-message">No login activity recorded.</p>';
}

function changePin() {
  const oldPin = $("oldPin").value.trim();
  const newPin = $("newPin").value.trim();

  if (oldPin !== pin) {
    showToast("Current PIN is incorrect.");
    return;
  }

  if (!/^\d{4}$/.test(newPin)) {
    showToast("New PIN must contain exactly 4 digits.");
    return;
  }

  if (newPin === pin) {
    showToast("New PIN must be different from current PIN.");
    return;
  }

  pin = newPin;
  localStorage.setItem("regnova_pin", pin);
  $("oldPin").value = "";
  $("newPin").value = "";
  addNotification("PIN Updated", "Your ATM PIN was changed in this browser.");
  showToast("ATM PIN updated successfully.");
}

// ======================================
// THEME
// ======================================

function toggleTheme() {
  document.body.classList.toggle("light");
  const theme = document.body.classList.contains("light") ? "light" : "dark";
  localStorage.setItem("regnova_theme", theme);
}

// ======================================
// RESET ACCOUNT DATA
// ======================================

function resetDemo() {
  if (!confirm("This will erase saved account activity and restore the starting account data. Continue?")) return;

  balance = 10000;
  pin = "1234";
  transactions = [];
  notifications = [];
  beneficiaries = [];
  goals = [];
  loginHistory = [];
  cardFrozen = false;
  failedAttempts = 0;
  lockedUntil = 0;

  localStorage.removeItem("regnova_balance");
  localStorage.removeItem("regnova_pin");
  localStorage.removeItem("regnova_transactions");
  localStorage.removeItem("regnova_notifications");
  localStorage.removeItem("regnova_beneficiaries");
  localStorage.removeItem("regnova_goals");
  localStorage.removeItem("regnova_login_history");
  localStorage.removeItem("regnova_card_frozen");

  persist();
  updateDashboard();
  renderTransactions();
  renderAnalytics();
  renderNotifications();
  renderSavingsGoals();
  renderBeneficiaries();
  renderSecurity();
  renderCard();
  loadTransferBeneficiaries();
  showToast("Account data restored.");
}

// ======================================
// STARTUP
// ======================================

document.addEventListener("DOMContentLoaded", () => {
  if (localStorage.getItem("regnova_theme") === "light") {
    document.body.classList.add("light");
  }

  updateDashboard();
  renderTransactions();
  renderAnalytics();
  renderNotifications();
  renderSavingsGoals();
  renderBeneficiaries();
  renderSecurity();
  renderCard();
  loadTransferBeneficiaries();

  $("pinInput").addEventListener("keydown", event => {
    if (event.key === "Enter") login();
  });
});
