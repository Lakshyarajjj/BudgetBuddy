import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["income", "expense"],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    date: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      default: "",
      maxlength: 500,
    },
    paymentMethod: {
      type: String,
      enum: ["cash", "upi", "card", "bank", "other"],
      default: "other",
    },

    // Used to identify automatically generated recurring expenses.
    recurringPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecurringPayment",
    },
    recurringPeriod: {
      type: String,
    },
  },
  {
    timestamps: true,
  },
);

transactionSchema.index({ userId: 1, date: -1 });

// Prevents the same recurring payment from being recorded
// more than once for the same billing period.
transactionSchema.index(
  {
    userId: 1,
    recurringPaymentId: 1,
    recurringPeriod: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      recurringPaymentId: { $type: "objectId" },
      recurringPeriod: { $type: "string" },
    },
  },
);

const Transaction = mongoose.model("Transaction", transactionSchema);

export default Transaction;
