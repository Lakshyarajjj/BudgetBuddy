"use strict";

/* =========================================
   BUDGETBUDDY 3.0
   Student Finance Management Application
========================================= */

const STORAGE_KEY = "budgetBuddyV3";
const QUEST_KEY = "budgetBuddyQuestV3";

const $ = (id) => document.getElementById(id);

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const monthKey = (date) => String(date || "").slice(0, 7);
const currentMonth = () => today().slice(0, 7);
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);


// Accurate financial sum using integer paise.
const sum = (list) => {
  const totalPaise = list.reduce((total, item) => {
    const amount = Number(item.amount || 0);

    if (!Number.isFinite(amount)) return total;

    return total + Math.round(amount * 100);
  }, 0);

  return totalPaise / 100;
};

const escapeHTML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char],
  );

const defaultData = {
  name: "Student",
  openingBalance: 0,
  monthlyBudget: 15000,
  expenses: [],
  incomes: [],
  goals: [],
  recurring: [],
  theme: "dark",
};

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (!saved || typeof saved !== "object") {
      return structuredClone(defaultData);
    }

    return {
      ...structuredClone(defaultData),
      ...saved,
      expenses: Array.isArray(saved.expenses) ? saved.expenses : [],
      incomes: Array.isArray(saved.incomes) ? saved.incomes : [],
      goals: Array.isArray(saved.goals) ? saved.goals : [],
      recurring: Array.isArray(saved.recurring) ? saved.recurring : [],
    };
  } catch {
    return structuredClone(defaultData);
  }
}

let data = loadData();

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

/* =========================================
   FINANCIAL CALCULATIONS
========================================= */

// FIX 1:
// Savings goals store their contributed amount
// in the "saved" property, not the "amount" property.


function totalSaved() {
  const totalPaise = data.goals.reduce((total, goal) => {
    const amount = Number(goal.saved || 0);

    if (!Number.isFinite(amount)) return total;

    return total + Math.round(amount * 100);
  }, 0);

  return totalPaise / 100;
}

// FIX 2:
// Do not add an invisible default opening balance.
// Available balance is based on tracked income,
// expenses and savings contributions.

function totals() {
  const income = sum(data.incomes);
  const expenses = sum(data.expenses);
  const savings = totalSaved();

  return {
    income,
    expenses,
    savings,
    balance: income - expenses - savings,
  };
}

function monthExpenses(month = currentMonth()) {
  return data.expenses.filter((item) => monthKey(item.date) === month);
}

function monthIncome(month = currentMonth()) {
  return data.incomes.filter((item) => monthKey(item.date) === month);
}

function monthSpent(month = currentMonth()) {
  return sum(monthExpenses(month));
}

function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => element.classList.remove("show"), 2800);
}

/* =========================================
   NAVIGATION
========================================= */

function navigate(page) {
  const target = $("page-" + page);
  if (!target) return;

  document
    .querySelectorAll(".page")
    .forEach((section) => section.classList.remove("active"));

  target.classList.add("active");

  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  if (page === "analytics") renderAnalytics();
  if (page === "insights") renderInsights();
  if (page === "calendar") renderCalendar();
  if (page === "quest") renderQuest();

  window.location.hash = page;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-page]").forEach((button) => {
  button.addEventListener("click", () => {
    navigate(button.dataset.page);
  });
});

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    if (
      button.dataset.action === "quick-expense" ||
      button.dataset.action === "focus-expense"
    ) {
      navigate("expenses");
      setTimeout(() => $("expense-title").focus(), 100);
    }
  });
});

/* =========================================
   GAMIFICATION ENGINE
========================================= */

const questDefaults = {
  xp: 0,
  streak: 0,
  lastActive: "",
  activityDays: [],
  expensesLogged: 0,
  incomeLogged: 0,
  goalsCreated: 0,
  analyticsVisits: 0,
  missionWeek: "",
  missionProgress: {},
  completedMissions: [],
  rewards: [],
};

function loadQuest() {
  try {
    return {
      ...questDefaults,
      ...JSON.parse(localStorage.getItem(QUEST_KEY)),
    };
  } catch {
    return { ...questDefaults };
  }
}

let quest = loadQuest();

function saveQuest() {
  localStorage.setItem(QUEST_KEY, JSON.stringify(quest));
}

function weekKey() {
  const d = new Date();
  const first = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d - first) / 86400000 + first.getDay() + 1) / 7);

  return `${d.getFullYear()}-W${week}`;
}

const missions = [
  {
    id: "expenses",
    title: "Expense Tracker",
    description: "Record 5 expenses this week.",
    icon: "🧾",
    target: 5,
  },
  {
    id: "income",
    title: "Money Maker",
    description: "Record 2 income transactions.",
    icon: "💸",
    target: 2,
  },
  {
    id: "goals",
    title: "Future Investor",
    description: "Create a savings goal.",
    icon: "🎯",
    target: 1,
  },
  {
    id: "analytics",
    title: "Financial Detective",
    description: "Review your analytics.",
    icon: "🔍",
    target: 1,
  },
];

const badgeDefinitions = [
  {
    id: "first-expense",
    name: "First Step",
    description: "Record your first expense.",
    icon: "🧾",
    check: () => quest.expensesLogged >= 1,
  },
  {
    id: "ten-expenses",
    name: "Expense Pro",
    description: "Record 10 expenses.",
    icon: "💳",
    check: () => quest.expensesLogged >= 10,
  },
  {
    id: "five-income",
    name: "Money Maker",
    description: "Record 5 income entries.",
    icon: "💰",
    check: () => quest.incomeLogged >= 5,
  },
  {
    id: "first-goal",
    name: "Dream Builder",
    description: "Create a savings goal.",
    icon: "🎯",
    check: () => quest.goalsCreated >= 1,
  },
  {
    id: "three-goals",
    name: "Goal Getter",
    description: "Create 3 savings goals.",
    icon: "🏆",
    check: () => quest.goalsCreated >= 3,
  },
  {
    id: "hundred-xp",
    name: "XP Hunter",
    description: "Earn 100 XP.",
    icon: "⚡",
    check: () => quest.xp >= 100,
  },
  {
    id: "streak-three",
    name: "Consistency King",
    description: "Reach a 3-day streak.",
    icon: "🔥",
    check: () => quest.streak >= 3,
  },
  {
    id: "streak-seven",
    name: "Unstoppable",
    description: "Reach a 7-day streak.",
    icon: "👑",
    check: () => quest.streak >= 7,
  },
];

function addXP(amount, message) {
  quest.xp += amount;

  saveQuest();
  toast(`+${amount} XP — ${message}`);

  renderQuest();
  checkBadges();
}

function markActive() {
  const current = today();

  if (quest.lastActive === current) return;

  const previousDate = new Date();
  previousDate.setDate(previousDate.getDate() - 1);

  const yesterday = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, "0")}-${String(previousDate.getDate()).padStart(2, "0")}`;

  quest.streak = quest.lastActive === yesterday ? quest.streak + 1 : 1;

  quest.lastActive = current;

  quest.activityDays = [...new Set([...quest.activityDays, current])].slice(
    -60,
  );

  saveQuest();
  addXP(10, "Daily activity bonus!");
}

function resetMissions() {
  const week = weekKey();

  if (quest.missionWeek !== week) {
    quest.missionWeek = week;
    quest.missionProgress = {};
    quest.completedMissions = [];

    saveQuest();
  }
}

function progressMission(id) {
  resetMissions();

  const mission = missions.find((item) => item.id === id);

  if (!mission || quest.completedMissions.includes(id)) {
    return;
  }

  quest.missionProgress[id] = Math.min(
    mission.target,
    (Number(quest.missionProgress[id]) || 0) + 1,
  );

  if (quest.missionProgress[id] >= mission.target) {
    quest.completedMissions.push(id);
    saveQuest();

    addXP(50, `Mission completed: ${mission.title}`);
  } else {
    saveQuest();
    renderQuest();
  }
}

function checkBadges() {
  badgeDefinitions.forEach((badge) => {
    if (!quest.rewards.includes(badge.id) && badge.check()) {
      quest.rewards.push(badge.id);
      saveQuest();

      toast(`🏆 Achievement unlocked: ${badge.name}`);
    }
  });

  renderBadges();
}

function levelInfo() {
  const level = Math.floor(quest.xp / 100) + 1;
  const progress = quest.xp % 100;

  let rank = "🌱 Beginner";

  if (level >= 20) rank = "👑 Money Master";
  else if (level >= 15) rank = "💎 Wealth Wizard";
  else if (level >= 10) rank = "🚀 Finance Legend";
  else if (level >= 5) rank = "🔥 Budget Champion";
  else if (level >= 3) rank = "⚡ Smart Spender";

  return { level, progress, rank };
}

function renderQuest() {
  const level = levelInfo();

  const values = {
    "quest-level-badge": `LEVEL ${level.level}`,
    "quest-player-name": data.name || "Money Rookie",
    "quest-rank": level.rank,
    "quest-xp": `${quest.xp} XP`,
    "quest-total-xp": quest.xp.toLocaleString("en-IN"),
    "quest-next-xp": `${100 - level.progress} XP to next level`,
    "quest-streak": `${quest.streak} days`,
    "quest-streak-large": `${quest.streak} days`,
    "quest-achievement-count": quest.rewards.length,
  };

  Object.entries(values).forEach(([id, value]) => {
    if ($(id)) $(id).textContent = value;
  });

  if ($("quest-xp-progress")) {
    $("quest-xp-progress").style.width = `${level.progress}%`;
  }

  if ($("quest-streak-message")) {
    $("quest-streak-message").textContent =
      quest.lastActive === today()
        ? "✅ You're active today. Come back tomorrow to continue your streak!"
        : "Complete a financial activity today to start or continue your streak.";
  }

  renderMissions();
  renderBadges();
  renderLeaderboard();
}

function renderMissions() {
  const container = $("quest-missions");
  if (!container) return;

  resetMissions();

  container.innerHTML = missions
    .map((mission) => {
      const progress = Number(quest.missionProgress[mission.id]) || 0;

      const completed = quest.completedMissions.includes(mission.id);

      const percent = (progress / mission.target) * 100;

      return `
      <article class="quest-mission ${completed ? "quest-complete" : ""}">
        <div class="quest-mission-top">
          <div>
            <h3>${mission.icon} ${escapeHTML(mission.title)}</h3>
            <p>${mission.description}</p>
          </div>
          <span class="quest-mission-xp">${completed ? "✓ COMPLETE" : "+50 XP"}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${percent}%"></div>
        </div>
        <div class="quest-mission-footer">
          <span>${progress}/${mission.target}</span>
          <span>${completed ? "Mission cleared!" : "Keep going!"}</span>
        </div>
      </article>`;
    })
    .join("");
}

function renderBadges() {
  const container = $("quest-badges");
  if (!container) return;

  container.innerHTML = badgeDefinitions
    .map((badge) => {
      const unlocked = quest.rewards.includes(badge.id);

      return `
      <article class="quest-badge ${unlocked ? "unlocked" : ""}">
        <div class="quest-badge-icon">${badge.icon}</div>
        <strong>${escapeHTML(badge.name)}</strong>
        <small>${escapeHTML(badge.description)}</small>
        <small>${unlocked ? "UNLOCKED ✓" : "LOCKED"}</small>
      </article>`;
    })
    .join("");

  if ($("quest-achievement-count")) {
    $("quest-achievement-count").textContent = quest.rewards.length;
  }
}

function renderLeaderboard() {
  const container = $("quest-leaderboard");
  if (!container) return;

  const players = [
    { name: "PixelPanda", xp: 1250, avatar: "🐼" },
    { name: "CashFlowKid", xp: 980, avatar: "🦊" },
    { name: "TheSaver", xp: 760, avatar: "🐸" },
    { name: "BudgetBoss", xp: 550, avatar: "🦁" },
    {
      name: data.name || "You",
      xp: quest.xp,
      avatar: "🐧",
      you: true,
    },
  ].sort((a, b) => b.xp - a.xp);

  container.innerHTML = players
    .map(
      (player, index) => `
    <div class="quest-player ${player.you ? "you" : ""}">
      <span class="quest-player-rank">
        ${["🥇", "🥈", "🥉"][index] || "#" + (index + 1)}
      </span>
      <span class="quest-player-avatar">${player.avatar}</span>
      <div class="quest-player-info">
        <strong>${escapeHTML(player.name)}${player.you ? " (You)" : ""}</strong>
        <small>${player.you ? "Your real XP" : "Demo player"}</small>
      </div>
      <span class="quest-player-xp">
        ${player.xp.toLocaleString("en-IN")} XP
      </span>
    </div>`,
    )
    .join("");
}

/* =========================================
   TRANSACTION HELPERS
========================================= */

function createTransaction(type, values) {
  const transaction = {
    id: uid(),
    title: values.title.trim(),
    amount: Number(values.amount),
    category: values.category,
    date: values.date,
    notes: values.notes || "",
  };

  if (
    !transaction.title ||
    !Number.isFinite(transaction.amount) ||
    transaction.amount <= 0
  ) {
    toast("Enter a valid title and amount.");
    return false;
  }

  if (!transaction.date) {
    toast("Please select a date.");
    return false;
  }

  if (type === "expense") {
    data.expenses.unshift(transaction);
  } else {
    data.incomes.unshift(transaction);
  }

  saveData();
  markActive();

  if (type === "expense") {
    quest.expensesLogged++;

    addXP(10, "Expense recorded!");
    progressMission("expenses");
  } else {
    quest.incomeLogged++;

    addXP(10, "Income recorded!");
    progressMission("income");
  }

  checkBadges();
  renderAll();

  return true;
}

function deleteTransaction(type, id) {
  if (!confirm("Delete this transaction?")) return;

  const key = type === "expense" ? "expenses" : "incomes";

  data[key] = data[key].filter((item) => item.id !== id);

  saveData();
  renderAll();

  toast("Transaction deleted.");
}

function transactionHTML(item, type) {
  const isIncome = type === "income";

  const iconMap = {
    Food: "🍔",
    Travel: "🚕",
    Shopping: "🛍️",
    Education: "📚",
    Entertainment: "🎮",
    Health: "💊",
    Bills: "🧾",
    Other: "💳",
    Allowance: "💵",
    Salary: "💼",
    Freelancing: "💻",
    Scholarship: "🎓",
    Business: "📈",
    Gift: "🎁",
  };

  return `
    <div class="transaction">
      <div class="transaction-icon">
        ${iconMap[item.category] || "💳"}
      </div>

      <div class="transaction-info">
        <strong>${escapeHTML(item.title)}</strong>
        <small>
          ${escapeHTML(item.category)} · ${escapeHTML(item.date)}
        </small>
      </div>

      <strong class="transaction-amount ${isIncome ? "positive" : "negative"}">
        ${isIncome ? "+" : "-"}${money(item.amount)}
      </strong>

      <div class="transaction-actions">
        <button
          data-edit="${escapeHTML(item.id)}"
          data-type="${type}"
          title="Edit"
        >✏️</button>

        <button
          data-delete="${escapeHTML(item.id)}"
          data-type="${type}"
          title="Delete"
        >🗑️</button>
      </div>
    </div>`;
}

function renderTransactionList(containerId, list, type) {
  const container = $(containerId);
  if (!container) return;

  container.innerHTML = list.length
    ? list.map((item) => transactionHTML(item, type)).join("")
    : `
      <div class="empty-state">
        <span>🪙</span>
        No transactions yet. Start tracking your money!
      </div>`;
}

/* =========================================
   DASHBOARD
========================================= */

function renderDashboard() {
  const total = totals();


const spent = monthSpent();
const budget = Number(data.monthlyBudget) || 0;

// Perform financial calculations in integer paise.
const spentPaise = Math.round(spent * 100);
const budgetPaise = Math.round(budget * 100);

const remaining = (budgetPaise - spentPaise) / 100;

const percent =
  budgetPaise > 0
    ? Math.min(100, (spentPaise / budgetPaise) * 100)
    : 0;


  $("dashboard-balance").textContent = money(total.balance);

  $("dashboard-income").textContent = money(total.income);

  $("dashboard-expenses").textContent = money(total.expenses);

  $("dashboard-saved").textContent = money(total.savings);

  $("dash-budget").textContent = money(budget);

  $("dash-month-spent").textContent = money(spent);

  $("dash-remaining").textContent = money(remaining);

  $("dash-goals").textContent = data.goals.length;

  $("budget-percent").textContent = `${Math.round(percent)}%`;

  $("budget-circle").style.background =
    `conic-gradient(var(--purple) ${percent * 3.6}deg,var(--surface-3) 0deg)`;

  $("budget-overview-text").textContent = budget
    ? `${money(spent)} spent`
    : "No budget set";

  $("budget-overview-caption").textContent = budget
    ? `${money(Math.max(0, remaining))} remaining this month`
    : "Create a budget to track your spending.";

  const recent = [
    ...data.expenses.map((item) => ({
      ...item,
      type: "expense",
    })),
    ...data.incomes.map((item) => ({
      ...item,
      type: "income",
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 5);

  $("recent-transactions").innerHTML = recent.length
    ? recent.map((item) => transactionHTML(item, item.type)).join("")
    : `
        <div class="empty-state">
          <span>✨</span>
          Your recent activity will appear here.
        </div>`;

  const recurring = data.recurring.slice(0, 4);

  $("dashboard-recurring").innerHTML = recurring.length
    ? recurring
        .map(
          (item) => `
              <div class="simple-item">
                <span>${escapeHTML(item.title)}</span>
                <strong>${money(item.amount)}</strong>
              </div>`,
        )
        .join("")
    : `<p class="muted">No upcoming payments added.</p>`;

  $("penny-message").textContent =
    total.balance < 0
      ? "Your spending is higher than your available funds. Review your transactions."
      : percent >= 90 && budget
        ? "You're close to your monthly budget. Keep an eye on your spending!"
        : "Every rupee you track is a step towards financial freedom.";
}

/* =========================================
   EXPENSES AND INCOME
========================================= */

function renderExpenses() {
  $("expense-total").textContent = money(sum(data.expenses));

  $("expense-month-total").textContent = money(monthSpent());

  const search = ($("expense-search").value || "").toLowerCase();

  const category = $("expense-filter").value;
  const sort = $("expense-sort").value;

  let list = data.expenses.filter(
    (item) =>
      item.title.toLowerCase().includes(search) &&
      (category === "all" || item.category === category),
  );

  if (sort === "newest") {
    list.sort((a, b) => b.date.localeCompare(a.date));
  }

  if (sort === "oldest") {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  if (sort === "high") {
    list.sort((a, b) => b.amount - a.amount);
  }

  if (sort === "low") {
    list.sort((a, b) => a.amount - b.amount);
  }

  renderTransactionList("expense-list", list, "expense");
}

function renderIncome() {
  $("income-total").textContent = money(sum(data.incomes));

  renderTransactionList("income-list", data.incomes, "income");
}

$("expense-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const success = createTransaction("expense", {
    title: $("expense-title").value,
    amount: $("expense-amount").value,
    category: $("expense-category").value,
    date: $("expense-date").value,
    notes: $("expense-notes").value,
  });

  if (success) {
    event.target.reset();
    $("expense-date").value = today();

    toast("Expense added successfully!");
  }
});

$("income-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const success = createTransaction("income", {
    title: $("income-title").value,
    amount: $("income-amount").value,
    category: $("income-category").value,
    date: $("income-date").value,
  });

  if (success) {
    event.target.reset();
    $("income-date").value = today();

    toast("Income added successfully!");
  }
});

$("expense-search").addEventListener("input", renderExpenses);

$("expense-filter").addEventListener("change", renderExpenses);

$("expense-sort").addEventListener("change", renderExpenses);

/* =========================================
   TRANSACTION EDITING
========================================= */

document.addEventListener("click", (event) => {
  const edit = event.target.closest("[data-edit]");
  const remove = event.target.closest("[data-delete]");

  if (edit) {
    const type = edit.dataset.type;

    const key = type === "expense" ? "expenses" : "incomes";

    const item = data[key].find((entry) => entry.id === edit.dataset.edit);

    if (!item) return;

    $("edit-id").value = item.id;
    $("edit-type").value = type;
    $("edit-title").value = item.title;
    $("edit-amount").value = item.amount;
    $("edit-category").value = item.category;
    $("edit-date").value = item.date;

    $("edit-modal").classList.add("open");
  }

  if (remove) {
    deleteTransaction(remove.dataset.type, remove.dataset.delete);
  }
});

$("close-modal").addEventListener("click", () => {
  $("edit-modal").classList.remove("open");
});

$("edit-modal").addEventListener("click", (event) => {
  if (event.target === $("edit-modal")) {
    $("edit-modal").classList.remove("open");
  }
});

$("edit-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const type = $("edit-type").value;

  const key = type === "expense" ? "expenses" : "incomes";

  const item = data[key].find((entry) => entry.id === $("edit-id").value);

  if (!item) return;

  const amount = Number($("edit-amount").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return toast("Enter a valid amount.");
  }

  item.title = $("edit-title").value.trim();
  item.amount = amount;
  item.category = $("edit-category").value.trim();
  item.date = $("edit-date").value;

  saveData();

  $("edit-modal").classList.remove("open");

  renderAll();

  toast("Transaction updated.");
});

/* =========================================
   BUDGET
========================================= */

$("budget-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const amount = Number($("budget-amount").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return toast("Enter a valid budget.");
  }

  data.monthlyBudget = amount;

  saveData();
  renderAll();

  toast("Monthly budget updated!");
});

function renderBudget() {
  const budget = Number(data.monthlyBudget) || 0;
  const spent = monthSpent();

  const left = budget - spent;

  const percent = budget ? (spent / budget) * 100 : 0;

  $("budget-amount").value = budget || "";

  $("budget-detail-total").textContent = money(budget);

  $("budget-detail-spent").textContent = money(spent);

  $("budget-detail-left").textContent = money(left);

  $("budget-progress").style.width = `${Math.min(100, percent)}%`;

  $("budget-status").textContent = !budget
    ? "Not configured"
    : percent > 100
      ? "Over budget"
      : percent >= 80
        ? "Near limit"
        : "On track";

  $("budget-warning").textContent = !budget
    ? "Set your budget to begin tracking."
    : percent > 100
      ? `You exceeded your budget by ${money(spent - budget)}.`
      : percent >= 80
        ? "You're approaching your budget limit. Be careful with additional spending."
        : `You have ${money(left)} available in this month's budget.`;

  const categories = {};

  monthExpenses().forEach((item) => {
    categories[item.category] =
      (categories[item.category] || 0) + Number(item.amount);
  });

  const entries = Object.entries(categories).sort((a, b) => b[1] - a[1]);

  $("budget-category-list").innerHTML = entries.length
    ? entries
        .map(
          ([name, value]) => `
              <div class="category-row">
                <div class="category-meta">
                  <span>${escapeHTML(name)}</span>
                  <strong>${money(value)}</strong>
                </div>
                <div class="category-track">
                  <div style="width:${spent ? (value / spent) * 100 : 0}%"></div>
                </div>
              </div>`,
        )
        .join("")
    : `<div class="empty-state">No spending recorded this month.</div>`;
}

/* =========================================
   ANALYTICS
========================================= */

function renderAnalytics() {
  const month = $("analytics-month").value || currentMonth();

  const expenses = monthExpenses(month);
  const incomes = monthIncome(month);

  const expenseTotal = sum(expenses);
  const incomeTotal = sum(incomes);

  $("analytics-income").textContent = money(incomeTotal);

  $("analytics-expenses").textContent = money(expenseTotal);

  $("analytics-net").textContent = money(incomeTotal - expenseTotal);

  const categories = {};

  expenses.forEach((item) => {
    categories[item.category] =
      (categories[item.category] || 0) + Number(item.amount);
  });

  const entries = Object.entries(categories).sort((a, b) => b[1] - a[1]);

  const max = Math.max(1, ...entries.map((entry) => entry[1]));

  $("analytics-categories").innerHTML = entries.length
    ? entries
        .map(
          ([name, value]) => `
              <div class="category-row">
                <div class="category-meta">
                  <span>${escapeHTML(name)}</span>
                  <strong>${money(value)}</strong>
                </div>
                <div class="category-track">
                  <div style="width:${(value / max) * 100}%"></div>
                </div>
              </div>`,
        )
        .join("")
    : `<div class="empty-state">No data for this month.</div>`;

  $("analytics-chart").innerHTML = entries.length
    ? entries
        .slice(0, 6)
        .map(
          ([name, value]) => `
              <div class="bar-row">
                <span>${escapeHTML(name)}</span>
                <div class="bar-track">
                  <div style="width:${(value / max) * 100}%"></div>
                </div>
                <strong>${Math.round((value / max) * 100)}%</strong>
              </div>`,
        )
        .join("")
    : `<div class="empty-state">Your chart will appear here.</div>`;

  const months = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date();

    d.setDate(1);
    d.setMonth(d.getMonth() - i);

    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleString("en-IN", {
        month: "short",
      }),
    });
  }

  const values = months.map((m) => sum(monthExpenses(m.key)));

  const maxValue = Math.max(1, ...values);

  $("monthly-trend").innerHTML = months
    .map(
      (m, index) => `
        <div class="trend-column">
          <div
            class="trend-bar"
            style="height:${Math.max(3, (values[index] / maxValue) * 115)}px"
          ></div>
          <small>${m.label}</small>
        </div>`,
    )
    .join("");
  }
    $("analytics-month").addEventListener("change", renderAnalytics);

/* =========================================
   AI-STYLE MONEY INSIGHTS
========================================= */

function renderInsights() {
  const month = currentMonth();
  const expenses = monthExpenses(month);
  const incomes = monthIncome(month);
  const total = sum(expenses);
  const incomeTotal = sum(incomes);
  const average = expenses.length ? total / expenses.length : 0;

  const previousDate = new Date();
  previousDate.setDate(1);
  previousDate.setMonth(previousDate.getMonth() - 1);
  const previousMonth = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, "0")}`;
  const previousTotal = sum(monthExpenses(previousMonth));

  const now = new Date();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dailyAverage = dayOfMonth > 0 ? total / dayOfMonth : 0;
  const projectedTotal = dailyAverage * daysInMonth;

  const categories = {};
  expenses.forEach((item) => {
    const category = item.category || "Other";
    categories[category] = (categories[category] || 0) + Number(item.amount || 0);
  });

  const entries = Object.entries(categories).sort((a, b) => b[1] - a[1]);
  const top = entries[0];
  const budget = Number(data.monthlyBudget) || 0;
  const budgetUsage = budget > 0 ? (total / budget) * 100 : null;
  const remaining = budget - total;
  const activeGoals = (data.goals || []).filter((goal) => goal.status !== "completed");
  const savingsRate = incomeTotal > 0 ? ((incomeTotal - total) / incomeTotal) * 100 : null;

  let score = 0;
  if (expenses.length > 0) {
    score = 60;
    if (budget > 0) {
      score += budgetUsage <= 60 ? 20 : budgetUsage <= 85 ? 10 : budgetUsage <= 100 ? 0 : -20;
    } else {
      score -= 5;
    }
    if (savingsRate !== null) {
      score += savingsRate >= 20 ? 15 : savingsRate > 0 ? 8 : -10;
    }
    if (activeGoals.length > 0) score += 5;
    score = Math.max(0, Math.min(100, Math.round(score)));
  }

  $("health-score").textContent = score ? `${score}/100` : "--";
  $("score-value").textContent = score || "--";
  $("health-label").textContent = !expenses.length
    ? "Add expenses to generate your indicator."
    : score >= 80
      ? "Your recorded spending is looking healthy. Keep it consistent."
      : score >= 60
        ? "You're building good habits. Check the recommendations below."
        : "Your spending needs attention. Review the alerts below.";

  $("score-ring").style.borderColor =
    score >= 80 ? "#4adea7" : score >= 60 ? "#facc15" : "#fb7185";

  $("insight-top-category").textContent = top ? top[0] : "--";
  $("insight-average").textContent = money(average);
  $("insight-count").textContent = expenses.length;
  $("insight-daily-average").textContent = money(dailyAverage);
  $("insight-projection").textContent = money(projectedTotal);

  let comparison = "No comparison yet";
  if (previousTotal > 0) {
    const change = ((total - previousTotal) / previousTotal) * 100;
    comparison = `${change > 0 ? "+" : ""}${change.toFixed(1)}%`;
  } else if (total > 0) {
    comparison = "New spending";
  } else {
    comparison = "No spending";
  }
  $("insight-change").textContent = comparison;

  const insights = [];

  if (!expenses.length) {
    insights.push([
      "👋 Start tracking",
      "Add your expenses as they happen. Once you have records, BudgetBuddy can compare months, estimate your spending pace and highlight patterns.",
    ]);
  } else {
    if (top && total > 0) {
      const share = (top[1] / total) * 100;
      insights.push([
        "📊 Your biggest spending category",
        `${top[0]} is your largest category at ${money(top[1])} (${share.toFixed(1)}% of this month's recorded expenses).`,
      ]);
      if (share >= 40) {
        insights.push([
          "🔎 Spending concentration",
          `${top[0]} makes up a large share of your spending. Check whether any purchases in this category can be reduced without affecting essentials.`,
        ]);
      }
    }

    if (previousTotal > 0) {
      const change = ((total - previousTotal) / previousTotal) * 100;
      if (change > 5) {
        insights.push([
          "📈 Spending is up",
          `You have recorded ${change.toFixed(1)}% more spending than last month so far. Compare categories before making changes.`,
        ]);
      } else if (change < -5) {
        insights.push([
          "📉 Spending is down",
          `Your recorded spending is ${Math.abs(change).toFixed(1)}% lower than last month. Keep an eye on essentials so the reduction is sustainable.`,
        ]);
      } else {
        insights.push([
          "⚖️ Spending is steady",
          "Your recorded spending is close to last month's total. Continue tracking to see whether this pattern holds.",
        ]);
      }
    } else {
      insights.push([
        "🗓️ Build your baseline",
        "After you have a full previous month of records, BudgetBuddy can give you a more useful month-to-month comparison.",
      ]);
    }

    if (budget > 0) {
      if (total > budget) {
        insights.push([
          "🚨 Monthly budget exceeded",
          `You are ${money(total - budget)} over your ${money(budget)} budget. Review optional spending and adjust your plan for the rest of the month.`,
        ]);
      } else {
        insights.push([
          "🎯 Budget status",
          `You have used ${budgetUsage.toFixed(1)}% of your budget and have ${money(remaining)} left.`,
        ]);
      }

      if (projectedTotal > budget && total <= budget) {
        insights.push([
          "⏳ Spending pace warning",
          `At your current average of ${money(dailyAverage)} per day, spending could reach about ${money(projectedTotal)} by month-end—above your budget. This is a simple estimate, not a prediction.`,
        ]);
      }
    } else {
      insights.push([
        "💡 Set a monthly budget",
        "A realistic monthly limit will help you compare your spending pace against a clear target.",
      ]);
    }

    if (savingsRate !== null) {
      insights.push([
        savingsRate >= 20 ? "🌱 Positive cash flow" : savingsRate >= 0 ? "💰 Room to save more" : "⚠️ Expenses exceed income",
        savingsRate >= 0
          ? `Your recorded income is ${money(incomeTotal)} and expenses are ${money(total)}. The difference is ${savingsRate.toFixed(1)}% of recorded income.`
          : `Your recorded expenses exceed this month's recorded income by ${money(total - incomeTotal)}. Check whether all income has been entered and review discretionary costs.`,
      ]);
    } else {
      insights.push([
        "💵 Track your income too",
        "Add your allowance, scholarship or earnings to see a more complete monthly cash-flow picture.",
      ]);
    }

    if (activeGoals.length === 0) {
      insights.push([
        "🎯 Give your savings a target",
        "Create a savings goal—even a small one—to make progress easier to measure.",
      ]);
    } else {
      const saved = activeGoals.reduce((value, goal) => value + Number(goal.saved || 0), 0);
      insights.push([
        "🏁 Keep your goals moving",
        `You have ${activeGoals.length} active savings goal${activeGoals.length === 1 ? "" : "s"} with ${money(saved)} saved so far.`,
      ]);
    }

    const largestExpense = expenses.reduce((largest, item) =>
      Number(item.amount || 0) > Number(largest?.amount || 0) ? item : largest, null);
    if (largestExpense) {
      insights.push([
        "🧾 Largest recorded expense",
        `${largestExpense.title || "Untitled expense"} is your largest transaction this month at ${money(largestExpense.amount)}.`,
      ]);
    }
  }

  $("insight-list").innerHTML = insights
    .map(
      ([title, description]) => `
        <div class="insight-item">
          <strong>${escapeHTML(title)}</strong>
          ${escapeHTML(description)}
        </div>`,
    )
    .join("");
}

/* =========================================
   SAVINGS GOALS
========================================= */

$("goal-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const target = Number($("goal-target").value);
  const initial = Number($("goal-initial").value) || 0;

  if (
    !Number.isFinite(target) ||
    target <= 0 ||
    initial < 0 ||
    initial > target
  ) {
    return toast("Check your savings amounts.");
  }

  data.goals.push({
    id: uid(),
    title: $("goal-title").value.trim(),
    target,
    saved: initial,
    date: $("goal-date").value,
  });

  saveData();

  quest.goalsCreated++;

  markActive();

  addXP(20, "Savings goal created!");

  progressMission("goals");
  checkBadges();

  event.target.reset();

  renderAll();

  toast("Savings goal created!");
});

function renderGoals() {
  // FIX: Calculate savings using each goal's saved property.
  const total = totalSaved();

  $("savings-total").textContent = `${money(total)} saved`;

  $("goals-list").innerHTML = data.goals.length
    ? data.goals
        .map((goal) => {
          const savedPaise = Math.round(Number(goal.saved || 0) * 100);
const targetPaise = Math.round(Number(goal.target || 1) * 100);

const percent = Math.min(
  100,
  (savedPaise / Math.max(1, targetPaise)) * 100,
);

          return `
              <article class="goal-card">
                <p class="eyebrow">SAVINGS GOAL</p>

                <h3>${escapeHTML(goal.title)}</h3>

                <p class="muted">
                  ${
                    goal.date
                      ? `Target date: ${escapeHTML(goal.date)}`
                      : "No target date"
                  }
                </p>

                <div class="goal-progress">
                  <div class="progress-track">
                    <div
                      class="progress-fill"
                      style="width:${percent}%"
                    ></div>
                  </div>
                </div>

                <div class="goal-footer">
                  <span>${money(goal.saved)} saved</span>
                  <strong>${Math.round(percent)}%</strong>
                </div>

                <div class="goal-footer">
                  <span>Target: ${money(goal.target)}</span>
                  <span>${money(Math.max(0, goal.target - goal.saved))} left</span>
                </div>

                <div class="goal-actions">
                <input
  type="number"
  min="0.01"
  step="any"
  placeholder="Add amount"
  id="contribute-${goal.id}"
>

                  <button
                    class="secondary-button"
                    data-contribute="${goal.id}"
                  >Add</button>

                  <button
                    class="danger-button"
                    data-goal-delete="${goal.id}"
                  >Delete</button>
                </div>
              </article>`;
        })
        .join("")
    : `
        <div class="empty-state">
          <span>🎯</span>
          Create your first savings goal.
        </div>`;
}

document.addEventListener("click", (event) => {
  const contribute = event.target.closest("[data-contribute]");

  const remove = event.target.closest("[data-goal-delete]");

  if (contribute) {
    const id = contribute.dataset.contribute;

    const goal = data.goals.find((item) => item.id === id);

    const input = $(`contribute-${id}`);
    const amount = Number(input.value);

    if (!goal || !Number.isFinite(amount) || amount <= 0) {
      return toast("Enter a valid contribution.");
    }

    if (totals().balance < amount) {
      return toast("Not enough available balance for this contribution.");
    }

    const currentSavedPaise = Math.round(Number(goal.saved || 0) * 100);
   const contributionPaise = Math.round(amount * 100);

goal.saved = (currentSavedPaise + contributionPaise) / 100;

    saveData();

    markActive();

    addXP(5, "Savings contribution!");

    renderAll();

    toast("Savings contribution recorded.");
  }

  if (remove) {
    if (!confirm("Delete this savings goal?")) return;

    data.goals = data.goals.filter(
      (goal) => goal.id !== remove.dataset.goalDelete,
    );

    saveData();
    renderAll();

    toast("Savings goal deleted.");
  }
});

/* =========================================
   CALENDAR
========================================= */

let calendarDate = new Date();
let selectedCalendarDate = today();

function renderCalendar() {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();

  $("calendar-month").textContent = calendarDate.toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const cells = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
    (day) => `<div class="calendar-cell heading">${day}</div>`,
  );

  for (let i = 0; i < firstDay; i++) {
    cells.push(`<div class="calendar-cell"></div>`);
  }

  for (let day = 1; day <= days; day++) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    const hasExpense = data.expenses.some((item) => item.date === key);

    const hasIncome = data.incomes.some((item) => item.date === key);

    cells.push(`
      <div class="calendar-cell ${key === today() ? "today" : ""} ${
        key === selectedCalendarDate ? "selected" : ""
      }">
        <button data-calendar-date="${key}">
          ${day}
          <div class="calendar-dots">
            ${hasIncome ? "🟢" : ""}
            ${hasExpense ? "🔴" : ""}
          </div>
        </button>
      </div>`);
  }

  $("calendar-grid").innerHTML = cells.join("");

  renderCalendarTransactions();
}

function renderCalendarTransactions() {
  const items = [
    ...data.expenses
      .filter((item) => item.date === selectedCalendarDate)
      .map((item) => ({
        ...item,
        type: "expense",
      })),

    ...data.incomes
      .filter((item) => item.date === selectedCalendarDate)
      .map((item) => ({
        ...item,
        type: "income",
      })),
  ];

  $("calendar-transactions").innerHTML = items.length
    ? items.map((item) => transactionHTML(item, item.type)).join("")
    : `
        <div class="empty-state">
          No transactions on ${selectedCalendarDate}.
        </div>`;
}

$("calendar-prev").addEventListener("click", () => {
  calendarDate.setMonth(calendarDate.getMonth() - 1);

  renderCalendar();
});

$("calendar-next").addEventListener("click", () => {
  calendarDate.setMonth(calendarDate.getMonth() + 1);

  renderCalendar();
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-calendar-date]");

  if (!button) return;

  selectedCalendarDate = button.dataset.calendarDate;

  renderCalendar();
  renderCalendarTransactions();
});

/* =========================================
   RECURRING PAYMENTS
========================================= */

$("recurring-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const amount = Number($("recurring-amount").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return toast("Enter a valid amount.");
  }

  data.recurring.unshift({
    id: uid(),
    title: $("recurring-title").value.trim(),
    amount,
    frequency: $("recurring-frequency").value,
    date: $("recurring-date").value,
  });

  saveData();

  markActive();

  addXP(10, "Recurring payment added!");

  event.target.reset();

  $("recurring-date").value = today();

  renderAll();
});

function renderRecurring() {
  $("recurring-list").innerHTML = data.recurring.length
    ? data.recurring
        .map(
          (item) => `
              <div class="transaction">
                <div class="transaction-icon">🔁</div>

                <div class="transaction-info">
                  <strong>${escapeHTML(item.title)}</strong>
                  <small>
                    ${escapeHTML(item.frequency)} · Due ${escapeHTML(item.date)} · ${item.active === false ? "Paused" : "Active"}
                  </small>
                </div>

                <strong class="transaction-amount">
                  ${money(item.amount)}
                </strong>

                <div class="transaction-actions">
                  <button
                    data-recurring-toggle="${item.id}"
                    title="${item.active === false ? "Resume" : "Pause"} payment"
                  >${item.active === false ? "▶️" : "⏸️"}</button>

                  <button
                    data-recurring-delete="${item.id}"
                    title="Delete"
                  >🗑️</button>
                </div>
              </div>`,
        )
        .join("")
    : `
        <div class="empty-state">
          No recurring payments yet.
        </div>`;
}

document.addEventListener("click", (event) => {
  const record = event.target.closest("[data-record-recurring]");

  const remove = event.target.closest("[data-recurring-delete]");

  if (record) {
    const item = data.recurring.find(
      (entry) => entry.id === record.dataset.recordRecurring,
    );

    if (!item) return;

    data.expenses.unshift({
      id: uid(),
      title: item.title,
      amount: item.amount,
      category: "Bills",
      date: today(),
      notes: "Recurring payment",
    });

    const date = new Date(item.date + "T00:00:00");

    if (item.frequency === "Weekly") {
      date.setDate(date.getDate() + 7);
    } else if (item.frequency === "Yearly") {
      date.setFullYear(date.getFullYear() + 1);
    } else {
      date.setMonth(date.getMonth() + 1);
    }

    item.date = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    saveData();

    markActive();

    quest.expensesLogged++;

    addXP(10, "Recurring expense recorded!");

    progressMission("expenses");
    checkBadges();

    renderAll();

    toast("Payment recorded as an expense.");
  }

  if (remove) {
    data.recurring = data.recurring.filter(
      (item) => item.id !== remove.dataset.recurringDelete,
    );

    saveData();
    renderAll();

    toast("Recurring payment deleted.");
  }
});

/* =========================================
   PROFILE AND THEME
   ========================================= */

$("profile-form").addEventListener("submit", (event) => {
  event.preventDefault();

  data.name = $("profile-name").value.trim() || "Student";

  saveData();
  renderAll();

  toast("Profile updated.");
});

function applyTheme() {
  document.body.classList.toggle("light-theme", data.theme === "light");

  $("theme-toggle").textContent = data.theme === "light" ? "☀️" : "🌙";
}

$("theme-toggle").addEventListener("click", () => {
  data.theme = data.theme === "light" ? "dark" : "light";

  saveData();
  applyTheme();
});

$("profile-button").addEventListener("click", () => {
  navigate("settings");
});

/* =========================================
   CSV EXPORT AND BACKUP
========================================= */

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });

  const url = URL.createObjectURL(blob);

  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  anchor.click();

  URL.revokeObjectURL(url);
}

function exportCSV() {
  const rows = [
    ["Type", "Title", "Category", "Amount", "Date"],

    ...data.expenses.map((item) => [
      "Expense",
      item.title,
      item.category,
      item.amount,
      item.date,
    ]),

    ...data.incomes.map((item) => [
      "Income",
      item.title,
      item.category,
      item.amount,
      item.date,
    ]),
  ];

  const csv = rows
    .map((row) =>
      row
        .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
        .join(","),
    )
    .join("\n");

  downloadFile("budgetbuddy-transactions.csv", csv, "text/csv;charset=utf-8");

  toast("CSV exported.");
}

$("export-expenses").addEventListener("click", exportCSV);

$("export-all").addEventListener("click", exportCSV);

$("backup-data").addEventListener("click", () => {
  const backup = {
    data,
    quest,
    version: 3,
  };

  downloadFile(
    "budgetbuddy-backup.json",
    JSON.stringify(backup, null, 2),
    "application/json",
  );

  toast("Backup downloaded.");
});

$("restore-data").addEventListener("change", async (event) => {
  const file = event.target.files[0];

  if (!file) return;

  try {
    const backup = JSON.parse(await file.text());

    if (
      !backup.data ||
      !Array.isArray(backup.data.expenses) ||
      !Array.isArray(backup.data.incomes)
    ) {
      throw new Error("Invalid backup");
    }

    if (
      !confirm("Restore this backup? Your current app data will be replaced.")
    ) {
      return;
    }

    data = {
      ...structuredClone(defaultData),
      ...backup.data,
    };

    if (backup.quest) {
      quest = {
        ...questDefaults,
        ...backup.quest,
      };
    }

    saveData();
    saveQuest();

    renderAll();
    applyTheme();

    toast("Backup restored.");
  } catch {
    toast("Invalid backup file.");
  } finally {
    event.target.value = "";
  }
});

/* =========================================
   RESET DATA
========================================= */

$("reset-data").addEventListener("click", () => {
  if (
    !confirm(
      "This permanently resets your BudgetBuddy data in this browser. Continue?",
    )
  ) {
    return;
  }

  if (
    !confirm(
      "Are you absolutely sure? Download a backup first if you need your data.",
    )
  ) {
    return;
  }

  data = structuredClone(defaultData);
  quest = { ...questDefaults };

  saveData();
  saveQuest();

  renderAll();
  applyTheme();

  toast("BudgetBuddy has been reset.");
});

/* =========================================
   RENDER EVERYTHING
========================================= */

function renderAll() {
  renderDashboard();
  renderExpenses();
  renderIncome();
  renderBudget();
  renderGoals();
  renderRecurring();
  renderQuest();

  $("profile-name").value = data.name;

  $("welcome-name").textContent = data.name;

  $("profile-button").textContent = (data.name || "S").charAt(0).toUpperCase();
}

/* =========================================
   INITIALIZATION
========================================= */

function initialize() {
  $("today-label").textContent = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  $("welcome-date").textContent = new Date()
    .toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .toUpperCase();

  $("expense-date").value = today();
  $("income-date").value = today();
  $("recurring-date").value = today();

  $("analytics-month").value = currentMonth();

  applyTheme();

  resetMissions();

  renderAll();

  const initialPage = window.location.hash.replace("#", "");

  if (initialPage && $("page-" + initialPage)) {
    navigate(initialPage);
  } else {
    navigate("dashboard");
  }

  console.log("BudgetBuddy 3.0 initialized successfully.");
}

initialize();


/* ==========================================
   BUDGETBUDDY — BACKEND AUTHENTICATION UI
========================================== */


/* ==========================================
   BUDGETBUDDY — BACKEND AUTHENTICATION UI
   Corrected landing page, login and signup
========================================== */

(function initializeBudgetBuddyAuth() {
  const API = window.BudgetBuddyAPI;

  if (!API) {
    console.error("BudgetBuddy API client not loaded.");
    return;
  }

  // Prevent duplicate authentication overlays.
  if (document.getElementById("bb-auth-overlay")) return;

  /* ---------- AUTHENTICATION STYLES ---------- */

  const style = document.createElement("style");

  style.id = "bb-auth-styles";

  style.textContent = `
    #bb-auth-overlay {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: grid;
      place-items: center;
      overflow-y: auto;
      box-sizing: border-box;
      padding: 24px;
      background: rgba(7, 7, 18, .97);
      backdrop-filter: blur(14px);
      font-family: inherit;
    }

    #bb-auth-layout {
      width: min(1180px, 100%);
      min-height: 620px;
      display: grid;
      grid-template-columns: 1fr 410px;
      align-items: center;
      gap: 45px;
      margin: auto;
    }

    #bb-landing {
      min-width: 0;
      padding: 35px 10px;
      color: white;
    }

    .bb-landing-brand {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 23px;
      font-weight: 800;
      letter-spacing: -.8px;
    }

    .bb-landing-brand > span:last-child > span {
      color: #b69cff;
    }

    .bb-landing-logo {
      width: 43px;
      height: 43px;
      display: grid;
      place-items: center;
      border-radius: 14px;
      background: linear-gradient(135deg,#7958ff,#c35be9);
      font-size: 24px;
      font-weight: 900;
    }

    .bb-landing-content {
      max-width: 620px;
      margin-top: 90px;
    }

    .bb-landing-pill {
      display: inline-block;
      padding: 9px 14px;
      border: 1px solid rgba(182,156,255,.3);
      border-radius: 30px;
      background: rgba(155,120,255,.1);
      color: #c4aaff;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 1.5px;
    }

    .bb-landing-content h1 {
      margin: 24px 0 18px;
      font-size: clamp(42px, 5.5vw, 70px);
      line-height: 1.05;
      letter-spacing: -3px;
    }

    .bb-landing-content h1 span {
      color: #b69cff;
    }

    .bb-landing-description {
      max-width: 490px;
      color: #aaa9bd;
      font-size: 16px;
      line-height: 1.8;
    }

    #bb-landing-signup {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 20px;
      margin-top: 22px;
      padding: 16px 23px;
      border: 0;
      border-radius: 12px;
      background: linear-gradient(110deg,#7958ff,#bd58e9);
      color: white;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
      transition: transform .2s, opacity .2s;
    }

    #bb-landing-signup:hover {
      transform: translateY(-3px);
      opacity: .9;
    }

    .bb-landing-note {
      margin-top: 15px;
      color: #85849b;
      font-size: 12px;
    }

    .bb-landing-features {
      display: grid;
      grid-template-columns: repeat(3,minmax(0,1fr));
      gap: 15px;
      margin-top: 65px;
    }

    .bb-landing-features > div {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 16px;
      border: 1px solid rgba(255,255,255,.09);
      border-radius: 15px;
      background: rgba(255,255,255,.035);
    }

    .bb-landing-features > div > span {
      color: #b69cff;
      font-size: 24px;
    }

    .bb-landing-features strong {
      color: white;
      font-size: 13px;
    }

    .bb-landing-features small {
      color: #9695aa;
      font-size: 11px;
      line-height: 1.5;
    }

    .bb-landing-footer {
      margin-top: 55px;
      color: #77768c;
      font-size: 10px;
      letter-spacing: 1.5px;
    }

    #bb-auth-card {
      box-sizing: border-box;
      width: 100%;
      padding: 34px;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 22px;
      background: #141426;
      color: #fff;
      box-shadow: 0 25px 80px rgba(0,0,0,.4);
    }

    .bb-auth-small-brand {
      color: #b69cff;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1.7px;
    }

    #bb-auth-card h2 {
      margin: 15px 0 8px;
      font-size: 27px;
    }

    #bb-auth-card p {
      color: #aaa9bd;
      line-height: 1.6;
    }

    #bb-auth-card label {
      display: block;
      margin-top: 17px;
      color: #ddd;
      font-size: 13px;
    }

    #bb-auth-card input {
      box-sizing: border-box;
      width: 100%;
      margin-top: 8px;
      padding: 13px;
      border: 1px solid #38384f;
      border-radius: 10px;
      background: #202035;
      color: white;
      font: inherit;
      outline: none;
    }

    #bb-auth-card input:focus {
      border-color: #9b78ff;
    }

    #bb-auth-submit {
      width: 100%;
      margin-top: 24px;
      padding: 14px;
      border: 0;
      border-radius: 10px;
      background: linear-gradient(110deg,#7958ff,#bd58e9);
      color: white;
      font-weight: 700;
      cursor: pointer;
    }

    #bb-auth-submit:disabled {
      opacity: .6;
      cursor: wait;
    }

    #bb-auth-switch {
      margin-top: 18px;
      text-align: center;
      color: #aaa9bd;
      font-size: 13px;
    }

    #bb-auth-switch button {
      padding: 5px;
      border: 0;
      background: none;
      color: #b69cff;
      cursor: pointer;
      font: inherit;
      font-weight: 700;
    }

    #bb-landing-login {
      display: block;
      width: 100%;
      margin-top: 16px;
      padding: 11px;
      border: 1px solid rgba(182,156,255,.3);
      border-radius: 10px;
      background: transparent;
      color: #c4aaff;
      cursor: pointer;
      font: inherit;
      font-size: 12px;
    }

    .bb-auth-terms {
      margin-top: 20px;
      text-align: center;
      font-size: 10px;
    }

    #bb-auth-error {
      min-height: 20px;
      margin-top: 12px;
      color: #ff8585 !important;
      font-size: 13px;
    }

    @media (max-width: 850px) {
      #bb-auth-layout {
        grid-template-columns: 1fr;
        max-width: 480px;
        gap: 15px;
      }

      #bb-landing {
        padding: 15px 5px;
      }

      .bb-landing-content {
        margin-top: 35px;
      }

      .bb-landing-content h1 {
        font-size: 45px;
      }

      .bb-landing-features {
        margin-top: 30px;
      }

      .bb-landing-footer {
        margin-top: 25px;
      }
    }

    @media (max-width: 480px) {
      #bb-auth-overlay {
        padding: 14px;
      }

      #bb-auth-card {
        padding: 23px;
      }

      .bb-landing-features {
        grid-template-columns: 1fr;
        gap: 8px;
      }

      .bb-landing-features > div {
        padding: 11px;
      }

      .bb-landing-content h1 {
        font-size: 39px;
      }
    }
  `;

  document.head.appendChild(style);

  /* ---------- CREATE AUTHENTICATION OVERLAY ---------- */

  const overlay = document.createElement("div");
  overlay.id = "bb-auth-overlay";

  // IMPORTANT: HTML must be assigned as a template string.
  overlay.innerHTML = `
    <div id="bb-auth-layout">

      <section id="bb-landing">

        <div class="bb-landing-brand">
          <span class="bb-landing-logo">B</span>
          <span>Budget<span>Buddy</span></span>
        </div>

        <div class="bb-landing-content">

          <span class="bb-landing-pill">
            ✦ MADE FOR STUDENT LIFE
          </span>

          <h1>
            Make your money<br>
            <span>make sense.</span>
          </h1>

          <p class="bb-landing-description">
            Your money, your rules. Track expenses, plan budgets
            and build better financial habits — all in one place.
          </p>

          <button type="button" id="bb-landing-signup">
            Get started for free <span>→</span>
          </button>

          <p class="bb-landing-note">
            No complicated spreadsheets. Just smarter money habits.
          </p>

        </div>

        <div class="bb-landing-features">

          <div>
            <span>◈</span>
            <strong>Track spending</strong>
            <small>Know where every rupee goes.</small>
          </div>

          <div>
            <span>◎</span>
            <strong>Set budgets</strong>
            <small>Stay in control of your money.</small>
          </div>

          <div>
            <span>↗</span>
            <strong>Build savings</strong>
            <small>Make progress towards your goals.</small>
          </div>

        </div>

        <p class="bb-landing-footer">
          BUDGETBUDDY © 2026 · YOUR FINANCIAL COMPANION
        </p>

      </section>

      <div id="bb-auth-card">

        <div class="bb-auth-heading">
          <span class="bb-auth-small-brand">
            BUDGETBUDDY ACCOUNT
          </span>

          <h2 id="bb-auth-title">Welcome back 👋</h2>

          <p id="bb-auth-description">
            Sign in to access your personal financial dashboard.
          </p>
        </div>

        <form id="bb-auth-form">

          <div id="bb-auth-name-wrap" hidden>
            <label>
              Your name
              <input
                id="bb-auth-name"
                type="text"
                maxlength="40"
                autocomplete="name"
              >
            </label>
          </div>

          <label>
            Email address
            <input
              id="bb-auth-email"
              type="email"
              required
              autocomplete="email"
              placeholder="you@example.com"
            >
          </label>

          <label>
            Password
            <input
              id="bb-auth-password"
              type="password"
              required
              minlength="8"
              autocomplete="current-password"
              placeholder="At least 8 characters"
            >
          </label>

          <button id="bb-auth-submit" type="submit">
            Sign in
          </button>

          <p id="bb-auth-error" role="alert"></p>

        </form>

        <div id="bb-auth-switch">
          New to BudgetBuddy?
          <button type="button" id="bb-auth-toggle">
            Create an account
          </button>
        </div>

        <button type="button" id="bb-landing-login">
          Already have an account? Sign in
        </button>

        <p class="bb-auth-terms">
          By continuing, you agree to use BudgetBuddy responsibly.
          Your financial records are personal.
        </p>

      </div>

    </div>
  `;

  document.body.appendChild(overlay);

  /* ---------- ELEMENT REFERENCES ---------- */

  let signupMode = false;

  const title = $("bb-auth-title");
  const description = $("bb-auth-description");
  const nameWrap = $("bb-auth-name-wrap");
  const nameInput = $("bb-auth-name");
  const emailInput = $("bb-auth-email");
  const passwordInput = $("bb-auth-password");
  const submitButton = $("bb-auth-submit");
  const errorBox = $("bb-auth-error");
  const switchBox = $("bb-auth-switch");
  const authForm = $("bb-auth-form");

  /* ---------- AUTHENTICATION MODE ---------- */

  function setMode(isSignup) {
    signupMode = Boolean(isSignup);

    title.textContent = signupMode
      ? "Create your account ✨"
      : "Welcome back 👋";

    description.textContent = signupMode
      ? "Start building better money habits today."
      : "Sign in to access your personal financial dashboard.";

    nameWrap.hidden = !signupMode;
    nameInput.required = signupMode;

    passwordInput.autocomplete = signupMode
      ? "new-password"
      : "current-password";

    submitButton.textContent = signupMode
      ? "Create account"
      : "Sign in";

    switchBox.innerHTML = signupMode
      ? 'Already have an account? <button type="button" id="bb-auth-toggle">Sign in</button>'
      : 'New to BudgetBuddy? <button type="button" id="bb-auth-toggle">Create an account</button>';

    errorBox.textContent = "";
  }

  // Use delegated handling because the toggle button is recreated.
  switchBox.addEventListener("click", (event) => {
    if (event.target.closest("#bb-auth-toggle")) {
      setMode(!signupMode);
    }
  });

  /* ---------- LANDING PAGE BUTTONS ---------- */

  $("bb-landing-signup").addEventListener("click", () => {
    setMode(true);
    nameInput.focus();
  });

  $("bb-landing-login").addEventListener("click", () => {
    setMode(false);
    emailInput.focus();
  });

  /* ---------- LOGOUT BUTTON ---------- */

  function addLogoutButton() {
    const header = document.querySelector(".topbar");

    if (!header || document.querySelector("#bb-logout")) return;

    const logout = document.createElement("button");

    logout.id = "bb-logout";
    logout.type = "button";
    logout.title = "Sign out";
    logout.setAttribute("aria-label", "Sign out of BudgetBuddy");

    logout.innerHTML = `
      <svg width="19" height="19" viewBox="0 0 24 24"
           fill="none" stroke="currentColor" stroke-width="1.8"
           stroke-linecap="round" stroke-linejoin="round">
        <path d="M10 17l5-5-5-5"/>
        <path d="M15 12H3"/>
        <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>
      </svg>
    `;

    Object.assign(logout.style, {
      width: "40px",
      height: "40px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: "12px",
      border: "1px solid rgba(255,255,255,0.12)",
      background: "rgba(255,255,255,0.06)",
      color: "#c4a5ff",
      cursor: "pointer",
      marginLeft: "10px",
      transition: "all 0.2s ease"
    });

    logout.addEventListener("mouseenter", () => {
      logout.style.background = "rgba(255,90,120,0.15)";
      logout.style.color = "#ff718c";
    });

    logout.addEventListener("mouseleave", () => {
      logout.style.background = "rgba(255,255,255,0.06)";
      logout.style.color = "#c4a5ff";
    });

    logout.addEventListener("click", () => {
      if (!confirm("Sign out of BudgetBuddy?")) return;

      API.logout();
      window.location.reload();
    });

    const profileButton = header.querySelector("#profile-button");

    if (profileButton) {
      profileButton.insertAdjacentElement("afterend", logout);
    } else {
      header.appendChild(logout);
    }
  }

  /* ---------- COMPLETE LOGIN / SIGNUP ---------- */

  async function completeAuthentication(result) {
    if (!result?.token) {
      throw new Error(
        "The server did not return an authentication token."
      );
    }

    API.saveToken(result.token);

    let profile = result.user;

    try {
      const response = await API.getProfile();
      profile = response.user || profile;
    } catch (error) {
      console.warn("Profile verification failed:", error);
    }

    if (profile?.name && typeof data !== "undefined") {
      data.name = profile.name;
      saveData();
      renderAll();
    }

    overlay.remove();
    style.remove();

    addLogoutButton();

    window.dispatchEvent(
      new Event("budgetbuddy:authenticated")
    );

    console.log("BudgetBuddy authentication successful.");
  }

  /* ---------- LOGIN / SIGNUP FORM ---------- */

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    errorBox.textContent = "";

    submitButton.disabled = true;
    submitButton.textContent = "Please wait...";

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    try {
      let result;

      if (signupMode) {
        const name = nameInput.value.trim();

        if (!name) {
          throw new Error("Please enter your name.");
        }

        result = await API.register({
          name,
          email,
          password
        });
      } else {
        result = await API.login({
          email,
          password
        });
      }

      await completeAuthentication(result);

    } catch (error) {
      console.error("Authentication failed:", error);

      errorBox.textContent =
        error.message || "Authentication failed. Please try again.";

      submitButton.disabled = false;

      submitButton.textContent = signupMode
        ? "Create account"
        : "Sign in";
    }
  });

  /* ---------- RESTORE EXISTING SESSION ---------- */

  async function checkExistingSession() {
    if (!API.getToken()) return;

    title.textContent = "Welcome back 👋";
    description.textContent = "Restoring your session...";

    authForm.hidden = true;
    switchBox.hidden = true;
    $("bb-landing-login").hidden = true;

    try {
      const profile = await API.getProfile();

      await completeAuthentication({
        token: API.getToken(),
        user: profile.user
      });

    } catch (error) {
      console.warn("Saved session is invalid:", error);

      API.clearToken();

      authForm.hidden = false;
      switchBox.hidden = false;
      $("bb-landing-login").hidden = false;

      setMode(false);

      toast("Your session expired. Please sign in again.");
    }
  }

  checkExistingSession();

})();

/* ==========================================
   BUDGETBUDDY — MONGODB FRONTEND INTEGRATION
   Uses the actual IDs and data attributes in index.html.
========================================== */

(function BudgetBuddyDatabaseIntegration() {
  const API = window.BudgetBuddyAPI;

  if (!API) {
    console.error("BudgetBuddy API client is unavailable.");
    return;
  }

  let loading = false;

  // Persistent connection status so a failed sync is visible, not just a toast.
  const statusBar = document.createElement("section");
  statusBar.id = "bb-sync-status";
  statusBar.className = "bb-sync-status";
  statusBar.setAttribute("role", "status");
  statusBar.setAttribute("aria-live", "polite");
  statusBar.innerHTML = `
    <span class="bb-sync-dot" aria-hidden="true"></span>
    <span class="bb-sync-message">Connecting to your account…</span>
    <span class="bb-sync-time"></span>
    <button type="button" class="bb-sync-retry" hidden>Retry</button>
  `;
  const mainContent = document.querySelector(".main-content");
  if (mainContent) mainContent.prepend(statusBar);

  function setSyncStatus(state, message, time = "") {
    statusBar.dataset.state = state;
    statusBar.querySelector(".bb-sync-message").textContent = message;
    statusBar.querySelector(".bb-sync-time").textContent = time;
    statusBar.querySelector(".bb-sync-retry").hidden = state !== "error";
  }

  statusBar.querySelector(".bb-sync-retry").addEventListener("click", () => {
    loadDatabaseData();
  });

  window.addEventListener("budgetbuddy:session-expired", () => {
    setSyncStatus("error", "Your session expired. Please sign in again.");
  });

  function extractArray(response, keys) {
    if (Array.isArray(response)) return response;
    for (const key of keys) {
      if (Array.isArray(response?.[key])) return response[key];
    }
    return [];
  }

  function dateOnly(value) {
    if (!value) return today();
    return String(value).slice(0, 10);
  }

  function transactionPayload(type, title, amount, category, date, note = "") {
    return {
      type,
      title,
      amount,
      category: category || "Other",
      date,
      note,
      paymentMethod: "other"
    };
  }

  async function loadDatabaseData() {
    if (loading) return;
    if (!API.getToken()) {
      statusBar.hidden = true;
      return;
    }
    statusBar.hidden = false;
    loading = true;
    setSyncStatus("loading", "Syncing your financial data…");

    try {
      const localBackupKey = "budgetBuddyPreBackendBackup";
      if (!localStorage.getItem(localBackupKey)) {
        localStorage.setItem(localBackupKey, JSON.stringify(data));
              }

      const [transactionResponse, budgetResponse, goalResponse, recurringResponse] =
        await Promise.all([
          API.getTransactions(),
          API.getBudgets(currentMonth()),
          API.getGoals(),
          API.getRecurring()
        ]);

      const transactions = extractArray(transactionResponse, ["transactions", "data"]);
      const budgets = extractArray(budgetResponse, ["budgets", "data"]);
      const goals = extractArray(goalResponse, ["goals", "data"]);
      const recurring = extractArray(recurringResponse, [
        "recurring",
        "payments",
        "recurringPayments",
        "data"
      ]);

      // The UI uses "title" for transaction names.
      data.expenses = transactions
        .filter(item => item.type === "expense")
        .map(item => ({
          id: String(item._id || item.id),
          title: item.title || item.name || "Expense",
          amount: Number(item.amount) || 0,
          category: item.category || "Other",
          date: dateOnly(item.date),
          notes: item.note || item.notes || ""
        }));

      data.incomes = transactions
        .filter(item => item.type === "income")
        .map(item => ({
          id: String(item._id || item.id),
          title: item.title || item.name || "Income",
          amount: Number(item.amount) || 0,
          category: item.category || "Other",
          date: dateOnly(item.date),
          notes: item.note || item.notes || ""
        }));

      const overallBudget = budgets.find(item => item.category === "Overall");
      data.monthlyBudget = overallBudget
        ? Number(overallBudget.limitAmount) || 0
        : 0;

      // The UI expects title, target, saved and date.
      data.goals = goals.map(goal => ({
        id: String(goal._id || goal.id),
        title: goal.name || goal.title || "Savings goal",
        target: Number(goal.targetAmount ?? goal.target) || 0,
        saved: Number(goal.savedAmount ?? goal.saved) || 0,
        date: dateOnly(goal.deadline || goal.date)
      }));

      // The UI expects title, frequency and date.
      data.recurring = recurring.map(item => ({
        id: String(item._id || item.id),
        title: item.name || item.title || "Recurring payment",
        amount: Number(item.amount) || 0,
        frequency: String(item.frequency || "monthly").replace(
          /^\w/,
          character => character.toUpperCase()
        ),
        date: dateOnly(item.nextDueDate || item.nextDate),
        active: item.active !== false
      }));

      saveData();
      renderAll();

      const syncedAt = new Intl.DateTimeFormat("en-IN", {
        hour: "2-digit", minute: "2-digit"
      }).format(new Date());
      setSyncStatus("connected", "Your data is synced with MongoDB.", `Last synced ${syncedAt}`);
      console.log("BudgetBuddy records loaded from MongoDB.", {
        expenses: data.expenses.length,
        incomes: data.incomes.length,
        budgets: budgets.length,
        goals: data.goals.length,
        recurring: data.recurring.length
      });
    } catch (error) {
      console.error("Database synchronization failed:", error);
      setSyncStatus("error", error.message || "Could not sync your cloud data.");
      toast(error.message || "Could not load your cloud data. Please retry.");
    } finally {
      loading = false;
    }
  }

  // Save expense and income using the real form field IDs from index.html.
  document.addEventListener("submit", async event => {
    const form = event.target;
    const isExpense = form.id === "expense-form";
    const isIncome = form.id === "income-form";
    if (!isExpense && !isIncome) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const type = isIncome ? "income" : "expense";
    const title = $(`${type}-title`)?.value.trim() || "";
    const amount = Number($(`${type}-amount`)?.value);
    const category = $(`${type}-category`)?.value || "Other";
    const date = $(`${type}-date`)?.value || "";
    const notes = isExpense ? ($("expense-notes")?.value || "") : "";

    if (!title || !Number.isFinite(amount) || amount <= 0 || !date) {
      toast("Enter valid transaction details.");
      return;
    }

    try {
      await API.addTransaction(
        transactionPayload(type, title, amount, category, date, notes)
      );
      form.reset();
      $(`${type}-date`).value = today();
      await loadDatabaseData();
      toast(`${isIncome ? "Income" : "Expense"} saved to your account.`);
    } catch (error) {
      console.error("Transaction save failed:", error);
      toast(error.message || "Could not save transaction.");
    }
  }, true);

  // Update an existing transaction. The actual modal field is #edit-title.
  document.addEventListener("submit", async event => {
    if (event.target.id !== "edit-form") return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const id = $("edit-id")?.value;
    const type = $("edit-type")?.value;
    const title = $("edit-title")?.value.trim() || "";
    const amount = Number($("edit-amount")?.value);
    const category = $("edit-category")?.value || "Other";
    const date = $("edit-date")?.value || "";

    if (!id || !["income", "expense"].includes(type) ||
        !title || !Number.isFinite(amount) || amount <= 0 || !date) {
      toast("Enter valid transaction details.");
      return;
    }

    try {
      await API.updateTransaction(id, transactionPayload(type, title, amount, category, date));
      $("edit-modal")?.classList.remove("open");
      await loadDatabaseData();
      toast("Transaction updated.");
    } catch (error) {
      console.error("Transaction update failed:", error);
      toast(error.message || "Could not update transaction.");
    }
  }, true);

  // Transaction, goal and recurring buttons use the data attributes rendered by this app.
  document.addEventListener("click", async event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const deleteTransactionButton = target.closest("[data-delete]");
    const editTransactionButton = target.closest("[data-edit]");
    const contributeButton = target.closest("[data-contribute]");
    const deleteGoalButton = target.closest("[data-goal-delete]");
    const toggleRecurringButton = target.closest("[data-recurring-toggle]");
    const deleteRecurringButton = target.closest("[data-recurring-delete]");

    if (deleteTransactionButton) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const id = deleteTransactionButton.dataset.delete;
      const type = deleteTransactionButton.dataset.type;
      const collection = type === "expense" ? data.expenses : data.incomes;
      const item = collection.find(entry => String(entry.id) === String(id));

      if (!item || !confirm(`Delete "${item.title}" permanently?`)) return;

      try {
        await API.deleteTransaction(id);
        await loadDatabaseData();
        toast("Transaction deleted.");
      } catch (error) {
        console.error(error);
        toast(error.message || "Could not delete transaction.");
      }
      return;
    }

    if (editTransactionButton) {
      // Allow the existing app's edit-modal handler to populate the modal.
      // Its form submission is intercepted above and saved through the API.
      return;
    }

    if (contributeButton) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const id = contributeButton.dataset.contribute;
      const goal = data.goals.find(item => String(item.id) === String(id));
      const input = $(`contribute-${id}`);
      const amount = Number(input?.value);

      if (!goal || !Number.isFinite(amount) || amount <= 0) {
        toast("Enter a valid contribution.");
        return;
      }

      if (amount > Math.max(0, goal.target - goal.saved)) {
        toast("Contribution exceeds the remaining goal amount.");
        return;
      }

      try {
        await API.contributeToGoal(id, amount);
        await loadDatabaseData();
        toast("Savings contribution recorded.");
      } catch (error) {
        console.error(error);
        toast(error.message || "Could not record contribution.");
      }
      return;
    }

    if (deleteGoalButton) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const id = deleteGoalButton.dataset.goalDelete;
      const goal = data.goals.find(item => String(item.id) === String(id));
      if (!goal || !confirm(`Delete "${goal.title}"?`)) return;

      try {
        await API.deleteGoal(id);
        await loadDatabaseData();
        toast("Savings goal deleted.");
      } catch (error) {
        console.error(error);
        toast(error.message || "Could not delete savings goal.");
      }
      return;
    }

    if (toggleRecurringButton) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const id = toggleRecurringButton.dataset.recurringToggle;
      try {
        await API.toggleRecurring(id);
        await loadDatabaseData();
        toast("Recurring payment status updated.");
      } catch (error) {
        console.error(error);
        toast(error.message || "Could not update recurring payment.");
      }
      return;
    }

    if (deleteRecurringButton) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const id = deleteRecurringButton.dataset.recurringDelete;
      const payment = data.recurring.find(item => String(item.id) === String(id));
      if (!payment || !confirm(`Delete "${payment.title}"?`)) return;

      try {
        await API.deleteRecurring(id);
        await loadDatabaseData();
        toast("Recurring payment deleted.");
      } catch (error) {
        console.error(error);
        toast(error.message || "Could not delete recurring payment.");
      }
    }
  }, true);

  // Save the overall monthly budget; actual field ID is #budget-amount.
  document.addEventListener("submit", async event => {
    if (event.target.id !== "budget-form") return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const amount = Number($("budget-amount")?.value);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Enter a valid budget.");
      return;
    }

    try {
      await API.saveBudget({
        category: "Overall",
        month: currentMonth(),
        limitAmount: amount
      });
      data.monthlyBudget = amount;
      saveData();
      renderAll();
      toast("Monthly budget saved.");
    } catch (error) {
      console.error(error);
      toast(error.message || "Could not save budget.");
    }
  }, true);

  // Save a goal using the actual #goal-title and #goal-date fields.
  document.addEventListener("submit", async event => {
    if (event.target.id !== "goal-form") return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const name = $("goal-title")?.value.trim() || "";
    const targetAmount = Number($("goal-target")?.value);
    const savedAmount = Number($("goal-initial")?.value || 0);
    const deadline = $("goal-date")?.value || undefined;

    if (!name || !Number.isFinite(targetAmount) || targetAmount <= 0 ||
        !Number.isFinite(savedAmount) || savedAmount < 0 || savedAmount > targetAmount) {
      toast("Enter valid savings goal details.");
      return;
    }

    try {
      const created = await API.addGoal({ name, targetAmount, deadline });
      const goalId = created.goal?._id || created.goal?.id;
      if (savedAmount > 0 && goalId) {
        await API.contributeToGoal(goalId, savedAmount);
      }
      event.target.reset();
      await loadDatabaseData();
      toast("Savings goal saved.");
    } catch (error) {
      console.error(error);
      toast(error.message || "Could not create savings goal.");
    }
  }, true);

  // Save recurring payment. The supplied HTML has no category field.
  document.addEventListener("submit", async event => {
    if (event.target.id !== "recurring-form") return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const name = $("recurring-title")?.value.trim() || "";
    const amount = Number($("recurring-amount")?.value);
    const frequency = ($("recurring-frequency")?.value || "Monthly").toLowerCase();
    const nextDueDate = $("recurring-date")?.value || "";

    if (!name || !Number.isFinite(amount) || amount <= 0 || !nextDueDate) {
      toast("Enter valid recurring payment details.");
      return;
    }

    try {
      await API.addRecurring({
        name,
        amount,
        category: "Bills",
        frequency,
        nextDueDate
      });
      event.target.reset();
      $("recurring-date").value = today();
      await loadDatabaseData();
      toast("Recurring payment saved.");
    } catch (error) {
      console.error(error);
      toast(error.message || "Could not save recurring payment.");
    }
  }, true);

  window.addEventListener("budgetbuddy:authenticated", loadDatabaseData);

  if (API.getToken()) {
    loadDatabaseData();
  }

  window.BudgetBuddyDatabase = { refresh: loadDatabaseData };
})();
