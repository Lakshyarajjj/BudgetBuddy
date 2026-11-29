import express from "express";
import mongoose from "mongoose";

import Budget from "../models/Budget.js";
import Goal from "../models/Goal.js";
import RecurringPayment from "../models/RecurringPayment.js";
import Transaction from "../models/Transaction.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// Protect every route in this file.
router.use(authMiddleware);

// ==========================================
// HELPER FUNCTIONS
// ==========================================

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const isValidAmount = (amount) =>
  typeof amount === "number" && Number.isFinite(amount) && amount > 0;

const getMonthKey = () => {
  const now = new Date();

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const getTotal = (records, type) => {
  const record = records.find((item) => item._id === type);
  return record ? record.total : 0;
};

// ==========================================
// RECURRING PAYMENT AUTOMATION
// ==========================================


const addRecurringInterval = (date, frequency) => {
  const next = new Date(date);

  if (frequency === "weekly") {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }

  const originalDay = next.getUTCDate();

  if (frequency === "monthly") {
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + 1);

    const lastDay = new Date(
      Date.UTC(
        next.getUTCFullYear(),
        next.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    next.setUTCDate(Math.min(originalDay, lastDay));
    return next;
  }

  if (frequency === "yearly") {
    const originalMonth = next.getUTCMonth();

    next.setUTCDate(1);
    next.setUTCFullYear(next.getUTCFullYear() + 1);
    next.setUTCMonth(originalMonth);

    const lastDay = new Date(
      Date.UTC(
        next.getUTCFullYear(),
        originalMonth + 1,
        0
      )
    ).getUTCDate();

    next.setUTCDate(Math.min(originalDay, lastDay));
    return next;
  }

  throw new Error(`Unsupported recurring frequency: ${frequency}`);
};

// This function is called by the background scheduler in server.js.
export async function processDueRecurringPayments() {
  const now = new Date();

  const duePayments = await RecurringPayment.find({
    active: true,
    nextDueDate: { $lte: now },
  }).select("_id userId");

  let processedCount = 0;

  for (const item of duePayments) {
    try {
      let payment = await RecurringPayment.findOne({
        _id: item._id,
        userId: item.userId,
        active: true,
        nextDueDate: { $lte: now },
      });

      // Process missed periods too, one billing period at a time.
      let safetyCounter = 0;

      while (
        payment &&
        payment.active &&
        payment.nextDueDate <= now &&
        safetyCounter < 1200
      ) {
        safetyCounter++;

        const dueDate = new Date(payment.nextDueDate);
        const recurringPeriod = dueDate.toISOString().slice(0, 10);

        try {
          await Transaction.create({
            userId: payment.userId,
            type: "expense",
            title: payment.name,
            amount: payment.amount,
            category: payment.category || "Other",
            date: dueDate,
            note: "Automatically recorded recurring payment.",
            paymentMethod: "other",
            recurringPaymentId: payment._id,
            recurringPeriod,
          });
        } catch (error) {
          // A duplicate means this billing period was already recorded.
          if (error.code !== 11000) {
            throw error;
          }
        }

        const nextDueDate = addRecurringInterval(
          dueDate,
          payment.frequency,
        );

        // Only advance if the payment still has the due date
        // that this worker just processed.
        const updatedPayment = await RecurringPayment.findOneAndUpdate(
          {
            _id: payment._id,
            userId: payment.userId,
            active: true,
            nextDueDate: dueDate,
          },
          {
            $set: { nextDueDate },
          },
          {
            new: true,
          },
        );

        if (updatedPayment) {
          processedCount++;
          payment = updatedPayment;
        } else {
          // Another worker may have processed it.
          // Reload before deciding whether more work is needed.
          payment = await RecurringPayment.findOne({
            _id: item._id,
            userId: item.userId,
            active: true,
            nextDueDate: { $lte: now },
          });
        }
      }

      if (safetyCounter >= 1200) {
        console.error(
          `Recurring payment ${item._id} reached the processing safety limit.`,
        );
      }
    } catch (error) {
      console.error(
        `Recurring payment processing failed for ${item._id}:`,
        error,
      );
    }
  }

  if (processedCount > 0) {
    console.log(
      `BudgetBuddy: processed ${processedCount} recurring billing period(s).`,
    );
  }

  return { processedCount };
}

// ==========================================
// DASHBOARD
// GET /api/dashboard
// ==========================================

router.get("/dashboard", async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.userId);

    const now = new Date();

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const month = getMonthKey();

    const [
      transactionSummary,
      monthlyTransactions,
      budgets,
      goals,
      recurringPayments,
      recentTransactions,
    ] = await Promise.all([
      Transaction.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" },
          },
        },
      ]),

      Transaction.aggregate([
        {
          $match: {
            userId,
            date: {
              $gte: startOfMonth,
              $lt: nextMonth,
            },
          },
        },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" },
          },
        },
      ]),

      Budget.find({ userId, month }).lean(),

      Goal.find({ userId }).lean(),

      RecurringPayment.find({
        userId,
        active: true,
      }).lean(),

      Transaction.find({ userId })
        .sort({ date: -1, createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const totalIncome = getTotal(transactionSummary, "income");

    const totalExpenses = getTotal(transactionSummary, "expense");

    const monthlyIncome = getTotal(monthlyTransactions, "income");

    const monthlyExpenses = getTotal(monthlyTransactions, "expense");

    const totalBudget = budgets.reduce(
      (sum, budget) => sum + budget.limitAmount,
      0,
    );

    const totalSaved = goals.reduce((sum, goal) => sum + goal.savedAmount, 0);

    const activeGoals = goals.filter((goal) => goal.status === "active").length;

    const monthlyRecurringCost = recurringPayments.reduce((sum, payment) => {
      let amount = payment.amount;

      if (payment.frequency === "weekly") {
        amount = (payment.amount * 52) / 12;
      }

      if (payment.frequency === "yearly") {
        amount = payment.amount / 12;
      }

      return sum + amount;
    }, 0);

    res.status(200).json({
      success: true,
      dashboard: {
        totalIncome,
        totalExpenses,
        balance: totalIncome - totalExpenses,

        monthlyIncome,
        monthlyExpenses,
        monthlyNet: monthlyIncome - monthlyExpenses,

        totalBudget,
        budgetRemaining: totalBudget - monthlyExpenses,

        totalSaved,
        activeGoals,

        recurringCount: recurringPayments.length,
        monthlyRecurringCost: Number(monthlyRecurringCost.toFixed(2)),

        recentTransactions,
      },
    });
  } catch (error) {
    console.error("Dashboard error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to load dashboard data.",
    });
  }
});

// ==========================================
// BUDGET ROUTES
// ==========================================

// CREATE OR UPDATE BUDGET
// POST /api/budgets


router.post("/recurring", async (req, res) => {
  try {
    const { name, amount, category, frequency, nextDueDate } = req.body;

    const validFrequencies = ["weekly", "monthly", "yearly"];

    if (
      !name ||
      typeof name !== "string" ||
      name.trim().length < 2 ||
      !isValidAmount(amount) ||
      !validFrequencies.includes(frequency) ||
      !nextDueDate ||
      typeof nextDueDate !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide valid recurring payment details.",
      });
    }

    let dueDate;

    // Treat date-picker values as calendar dates in UTC.
    // This prevents timezone conversion from changing the date.
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDueDate)) {
      const [year, month, day] = nextDueDate.split("-").map(Number);

      dueDate = new Date(Date.UTC(year, month - 1, day));

      const isValidCalendarDate =
        dueDate.getUTCFullYear() === year &&
        dueDate.getUTCMonth() === month - 1 &&
        dueDate.getUTCDate() === day;

      if (!isValidCalendarDate) {
        return res.status(400).json({
          success: false,
          message: "Invalid recurring payment date.",
        });
      }
    } else {
      dueDate = new Date(nextDueDate);

      if (Number.isNaN(dueDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid recurring payment date.",
        });
      }
    }

    const payment = await RecurringPayment.create({
      userId: req.userId,
      name: name.trim(),
      amount: Math.round(Number(amount) * 100) / 100,
      category: category || "Other",
      frequency,
      nextDueDate: dueDate,
      active: true,
    });

    return res.status(201).json({
      success: true,
      message: "Recurring payment saved.",
      payment,
    });
  } catch (error) {
    console.error("Create recurring payment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save recurring payment.",
    });
  }
});

// GET BUDGETS
// GET /api/budgets?month=2026-11

router.get("/budgets", async (req, res) => {
  try {
    const month = req.query.month || getMonthKey();

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({
        success: false,
        message: "Invalid month format. Use YYYY-MM.",
      });
    }

    const budgets = await Budget.find({
      userId: req.userId,
      month,
    }).sort({ category: 1 });

    res.status(200).json({
      success: true,
      count: budgets.length,
      budgets,
    });
  } catch (error) {
    console.error("Get budgets error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch budgets.",
    });
  }
});

// DELETE BUDGET
// DELETE /api/budgets/:id

router.delete("/budgets/:id", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid budget ID.",
      });
    }

    const budget = await Budget.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!budget) {
      return res.status(404).json({
        success: false,
        message: "Budget not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Budget deleted successfully.",
    });
  } catch (error) {
    console.error("Delete budget error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to delete budget.",
    });
  }
});

// ==========================================
// SAVINGS GOAL ROUTES
// ==========================================

// CREATE GOAL
// POST /api/goals

router.post("/goals", async (req, res) => {
  try {
    const { name, targetAmount, deadline } = req.body;

    if (
      !name ||
      typeof name !== "string" ||
      name.trim().length < 2 ||
      !isValidAmount(targetAmount)
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid goal name and target amount.",
      });
    }

    let parsedDeadline;

    if (deadline) {
      parsedDeadline = new Date(deadline);

      if (Number.isNaN(parsedDeadline.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid goal deadline.",
        });
      }
    }

    const goal = await Goal.create({
      userId: req.userId,
      name: name.trim(),
      targetAmount,
      savedAmount: 0,
      ...(parsedDeadline && { deadline: parsedDeadline }),
      status: "active",
    });

    res.status(201).json({
      success: true,
      message: "Savings goal created successfully.",
      goal,
    });
  } catch (error) {
    console.error("Create goal error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to create savings goal.",
    });
  }
});

// GET ALL GOALS
// GET /api/goals

router.get("/goals", async (req, res) => {
  try {
    const goals = await Goal.find({
      userId: req.userId,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: goals.length,
      goals,
    });
  } catch (error) {
    console.error("Get goals error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch savings goals.",
    });
  }
});

// CONTRIBUTE TO GOAL
// PATCH /api/goals/:id/contribute

router.patch("/goals/:id/contribute", async (req, res) => {
  try {
    const { amount } = req.body;

    if (!isValidId(req.params.id) || !isValidAmount(amount)) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid goal ID and contribution amount.",
      });
    }

    const goal = await Goal.findOne({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: "Savings goal not found.",
      });
    }

    if (goal.status === "completed") {
      return res.status(400).json({
        success: false,
        message: "This savings goal is already completed.",
      });
    }

    goal.savedAmount += amount;

    if (goal.savedAmount >= goal.targetAmount) {
      goal.savedAmount = goal.targetAmount;
      goal.status = "completed";
    }

    await goal.save();

    res.status(200).json({
      success: true,
      message: "Savings contribution recorded.",
      goal,
    });
  } catch (error) {
    console.error("Contribute to goal error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to update savings goal.",
    });
  }
});

// DELETE GOAL
// DELETE /api/goals/:id

router.delete("/goals/:id", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid goal ID.",
      });
    }

    const goal = await Goal.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: "Savings goal not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Savings goal deleted successfully.",
    });
  } catch (error) {
    console.error("Delete goal error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to delete savings goal.",
    });
  }
});

// ==========================================
// RECURRING PAYMENT ROUTES
// ==========================================

// CREATE RECURRING PAYMENT
// POST /api/recurring

router.post("/recurring", async (req, res) => {
  try {
    const { name, amount, category, frequency, nextDueDate } = req.body;

    const validFrequencies = ["weekly", "monthly", "yearly"];

    const dueDate = new Date(nextDueDate);

    if (
      !name ||
      typeof name !== "string" ||
      name.trim().length < 2 ||
      !isValidAmount(amount) ||
      !validFrequencies.includes(frequency) ||
      !nextDueDate ||
      Number.isNaN(dueDate.getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide valid recurring payment details.",
      });
    }

    const payment = await RecurringPayment.create({
      userId: req.userId,
      name: name.trim(),
      amount,
      category: category || "Other",
      frequency,
      nextDueDate: dueDate,
      active: true,
    });

    res.status(201).json({
      success: true,
      message: "Recurring payment saved.",
      payment,
    });
  } catch (error) {
    console.error("Create recurring payment error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to save recurring payment.",
    });
  }
});

// GET RECURRING PAYMENTS
// GET /api/recurring

router.get("/recurring", async (req, res) => {
  try {
    const payments = await RecurringPayment.find({
      userId: req.userId,
    }).sort({ nextDueDate: 1 });

    res.status(200).json({
      success: true,
      count: payments.length,
      payments,
    });
  } catch (error) {
    console.error("Get recurring payments error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch recurring payments.",
    });
  }
});

// TOGGLE RECURRING PAYMENT
// PATCH /api/recurring/:id/toggle

router.patch("/recurring/:id/toggle", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring payment ID.",
      });
    }

    const payment = await RecurringPayment.findOne({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Recurring payment not found.",
      });
    }

    payment.active = !payment.active;

    await payment.save();

    res.status(200).json({
      success: true,
      message: payment.active
        ? "Recurring payment activated."
        : "Recurring payment paused.",
      payment,
    });
  } catch (error) {
    console.error("Toggle recurring payment error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to update recurring payment.",
    });
  }
});

// DELETE RECURRING PAYMENT
// DELETE /api/recurring/:id

router.delete("/recurring/:id", async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring payment ID.",
      });
    }

    const payment = await RecurringPayment.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Recurring payment not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Recurring payment deleted successfully.",
    });
  } catch (error) {
    console.error("Delete recurring payment error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to delete recurring payment.",
    });
  }
});

// ==========================================
// EXPORT ROUTER
// ==========================================

export default router;
