import express from "express";
import mongoose from "mongoose";

import Transaction from "../models/Transaction.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

function isValidMonth(value) {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function monthStart(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex, 1));
}

// GET /api/analytics?month=YYYY-MM
router.get("/", async (req, res) => {
  try {
    const now = new Date();
    const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const month = req.query.month || currentMonth;

    if (!isValidMonth(month)) {
      return res.status(400).json({
        success: false,
        message: "Invalid month. Use YYYY-MM.",
      });
    }

    const [year, monthNumber] = month.split("-").map(Number);
    const selectedStart = monthStart(year, monthNumber - 1);
    const selectedEnd = monthStart(year, monthNumber);
    const sixMonthStart = monthStart(year, monthNumber - 6);
    const userId = new mongoose.Types.ObjectId(req.userId);

    const [selectedSummary, categoryRows, trendRows, transactionCount] =
      await Promise.all([
        Transaction.aggregate([
          {
            $match: {
              userId,
              date: { $gte: selectedStart, $lt: selectedEnd },
            },
          },
          {
            $group: {
              _id: "$type",
              total: { $sum: "$amount" },
              count: { $sum: 1 },
            },
          },
        ]),
        Transaction.aggregate([
          {
            $match: {
              userId,
              type: "expense",
              date: { $gte: selectedStart, $lt: selectedEnd },
            },
          },
          {
            $group: {
              _id: "$category",
              total: { $sum: "$amount" },
              count: { $sum: 1 },
            },
          },
          { $sort: { total: -1 } },
        ]),
        Transaction.aggregate([
          {
            $match: {
              userId,
              date: { $gte: sixMonthStart, $lt: selectedEnd },
            },
          },
          {
            $group: {
              _id: {
                year: { $year: "$date" },
                month: { $month: "$date" },
              },
              income: {
                $sum: {
                  $cond: [{ $eq: ["$type", "income"] }, "$amount", 0],
                },
              },
              expenses: {
                $sum: {
                  $cond: [{ $eq: ["$type", "expense"] }, "$amount", 0],
                },
              },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
        ]),
        Transaction.countDocuments({
          userId,
          date: { $gte: selectedStart, $lt: selectedEnd },
        }),
      ]);

    const incomeRow = selectedSummary.find((row) => row._id === "income");
    const expenseRow = selectedSummary.find((row) => row._id === "expense");
    const totalIncome = incomeRow?.total || 0;
    const totalExpenses = expenseRow?.total || 0;
    const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const daysElapsed =
      year === now.getUTCFullYear() && monthNumber === now.getUTCMonth() + 1
        ? now.getUTCDate()
        : daysInMonth;
    const averageDailyExpense = daysElapsed
      ? Number((totalExpenses / daysElapsed).toFixed(2))
      : 0;

    const monthlyTrend = trendRows.map((row) => ({
      month: `${row._id.year}-${String(row._id.month).padStart(2, "0")}`,
      income: Number(row.income.toFixed(2)),
      expenses: Number(row.expenses.toFixed(2)),
      net: Number((row.income - row.expenses).toFixed(2)),
    }));

    return res.status(200).json({
      success: true,
      month,
      analytics: {
        totalIncome: Number(totalIncome.toFixed(2)),
        totalExpenses: Number(totalExpenses.toFixed(2)),
        net: Number((totalIncome - totalExpenses).toFixed(2)),
        transactionCount,
        averageDailyExpense,
        topExpenseCategory: categoryRows[0]?._id || null,
        categoryBreakdown: categoryRows.map((row) => ({
          category: row._id,
          amount: Number(row.total.toFixed(2)),
          transactionCount: row.count,
          percentage: totalExpenses
            ? Number(((row.total / totalExpenses) * 100).toFixed(1))
            : 0,
        })),
        monthlyTrend,
      },
    });
  } catch (error) {
    console.error("Analytics error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to generate financial analytics.",
    });
  }
});

export default router;
