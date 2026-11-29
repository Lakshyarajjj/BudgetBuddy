"use strict";

/* BudgetBuddy API client: Node/Express backend.
   For deployment, set window.BUDGETBUDDY_API_URL before this file loads,
   or change the meta tag in index.html. */
const API_BASE_URL = (() => {
  const configured = window.BUDGETBUDDY_API_URL ||
    document.querySelector('meta[name="budgetbuddy-api-url"]')?.content ||
    "https://budgetbuddy-x9jk.onrender.com/api";
  return String(configured).trim().replace(/\/$/, "");
})();

const BudgetBuddyAPI = (() => {
  const TOKEN_KEY = "budgetBuddyToken";

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function saveToken(token) {
    if (!token) throw new Error("Authentication token missing.");
    localStorage.setItem(TOKEN_KEY, token);
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  async function request(endpoint, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let response;
    try {
      response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options, headers, signal: controller.signal
      });
    } catch (error) {
      if (error?.name === "AbortError") {
        throw new Error("The server took too long to respond. Please try again.");
      }
      throw new Error("Cannot connect to BudgetBuddy backend. Check your connection and try again.");
    } finally {
      window.clearTimeout(timeout);
    }

    const raw = await response.text();
    let result = {};
    try { result = raw ? JSON.parse(raw) : {}; }
    catch { result = { message: raw.slice(0, 180) }; }

    if (!response.ok) {
      if (response.status === 401) {
        clearToken();
        window.dispatchEvent(new Event("budgetbuddy:session-expired"));
      }
      throw new Error(result.message || result.error || `Request failed (${response.status}).`);
    }
    return result;
  }

  return {
    getToken, saveToken, clearToken, logout: clearToken,
    getBaseURL: () => API_BASE_URL,
    register: user => request("/auth/register", { method: "POST", body: JSON.stringify(user) }),
    login: credentials => request("/auth/login", { method: "POST", body: JSON.stringify(credentials) }),
    getProfile: () => request("/auth/me"),
    getDashboard: () => request("/dashboard"),
    getTransactions: () => request("/transactions"),
    getSummary: () => request("/transactions/summary"),
    addTransaction: transaction => request("/transactions", { method: "POST", body: JSON.stringify(transaction) }),
    updateTransaction: (id, transaction) => request(`/transactions/${id}`, { method: "PUT", body: JSON.stringify(transaction) }),
    deleteTransaction: id => request(`/transactions/${id}`, { method: "DELETE" }),
    getBudgets: (month = "") => request(`/budgets${month ? `?month=${encodeURIComponent(month)}` : ""}`),
    saveBudget: budget => request("/budgets", { method: "POST", body: JSON.stringify(budget) }),
    deleteBudget: id => request(`/budgets/${id}`, { method: "DELETE" }),
    getGoals: () => request("/goals"),
    addGoal: goal => request("/goals", { method: "POST", body: JSON.stringify(goal) }),
    contributeToGoal: (id, amount) => request(`/goals/${id}/contribute`, { method: "PATCH", body: JSON.stringify({ amount }) }),
    deleteGoal: id => request(`/goals/${id}`, { method: "DELETE" }),
    getRecurring: () => request("/recurring"),
    addRecurring: payment => request("/recurring", { method: "POST", body: JSON.stringify(payment) }),
    toggleRecurring: id => request(`/recurring/${id}/toggle`, { method: "PATCH" }),
    deleteRecurring: id => request(`/recurring/${id}`, { method: "DELETE" }),
    getAnalytics: (month = "") => request(`/analytics${month ? `?month=${encodeURIComponent(month)}` : ""}`)
  };
})();

window.BudgetBuddyAPI = BudgetBuddyAPI;
