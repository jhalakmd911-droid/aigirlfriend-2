"use client";

import { useMemo, useState } from "react";
import { Check, Download, Plus, Printer, Trash2, X } from "lucide-react";
import type { LedgerEntry } from "@/lib/types";

interface LedgerModalProps {
  entries: LedgerEntry[];
  onChange: (next: LedgerEntry[]) => void;
  onClose: () => void;
}

export default function LedgerModal({ entries, onChange, onClose }: LedgerModalProps) {
  const [type, setType] = useState<LedgerEntry["type"]>("income");
  const [category, setCategory] = useState("Sales");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let due = 0;
    for (const e of entries) {
      if (e.type === "income") income += e.amount;
      else if (e.type === "expense") expense += e.amount;
      else if (e.type === "due" && !e.paid) due += e.amount;
    }
    return { income, expense, due, profit: income - expense };
  }, [entries]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0 || !description.trim()) return;
    const item: LedgerEntry = {
      id: `l_${Date.now()}`,
      date,
      type,
      category: category.trim() || "General",
      description: description.trim(),
      amount: num,
      paid: type !== "due",
    };
    onChange([item, ...entries]);
    setDescription("");
    setAmount("");
  };

  const exportCsv = () => {
    const header = "Date,Type,Category,Description,Amount,Status";
    const rows = entries.map((e) =>
      [
        e.date,
        e.type,
        `"${e.category.replace(/"/g, '""')}"`,
        `"${e.description.replace(/"/g, '""')}"`,
        e.amount,
        e.paid ? "Paid" : "Due",
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lily-business-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="ui-modal-backdrop" role="dialog" aria-modal="true" aria-label="Lily Business Ledger">
      <div className="ui-modal-sheet">
        <div className="ui-modal-head">
          <div>
            <h3 className="ui-modal-title">Lily • Business Ledger (হিসাবের খাতা)</h3>
            <p className="ui-modal-sub">Daily income, expenses, dues & Profit/Loss</p>
          </div>
          <div className="ui-modal-head-actions">
            <button type="button" className="ui-chip-btn" onClick={exportCsv}>
              <Download size={13} /> Excel/CSV
            </button>
            <button type="button" className="ui-icon-btn" onClick={() => window.print()} title="Print / PDF">
              <Printer size={15} />
            </button>
            <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="ui-ledger-stats">
          <div className="ui-stat-card is-income">
            <span>Income (আয়)</span>
            <strong>৳{totals.income.toLocaleString()}</strong>
          </div>
          <div className="ui-stat-card is-expense">
            <span>Expense (খরচ)</span>
            <strong>৳{totals.expense.toLocaleString()}</strong>
          </div>
          <div className="ui-stat-card is-profit">
            <span>Profit/Loss</span>
            <strong>৳{totals.profit.toLocaleString()}</strong>
          </div>
          <div className="ui-stat-card is-due">
            <span>Due (বকেয়া)</span>
            <strong>৳{totals.due.toLocaleString()}</strong>
          </div>
        </div>

        <form className="ui-ledger-form" onSubmit={handleAdd}>
          <select value={type} onChange={(e) => setType(e.target.value as LedgerEntry["type"])} className="ui-field">
            <option value="income">Income (আয়)</option>
            <option value="expense">Expense (খরচ)</option>
            <option value="due">Due (বকেয়া)</option>
          </select>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ui-field" />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category"
            className="ui-field"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="বিবরণ / Description"
            className="ui-field"
          />
          <input
            type="number"
            min="1"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="৳ Amount"
            className="ui-field"
          />
          <button type="submit" className="ui-primary-btn">
            <Plus size={14} /> Add
          </button>
        </form>

        <div className="ui-modal-scroll">
          {entries.length === 0 ? (
            <div className="ui-empty-state">
              <p>এখনও কোনো হিসাব যোগ করা হয়নি। উপরে প্রথম এন্ট্রি লিখুন।</p>
            </div>
          ) : (
            <div className="ui-ledger-list">
              {entries.map((entry) => (
                <div key={entry.id} className="ui-ledger-row">
                  <div className="ui-ledger-info">
                    <strong>{entry.description}</strong>
                    <span>
                      {entry.date} • {entry.category} • {entry.type.toUpperCase()}
                      {entry.type === "due" ? (entry.paid ? " (Paid)" : " (Pending)") : ""}
                    </span>
                  </div>
                  <div className="ui-ledger-right">
                    <span className={`ui-ledger-amount is-${entry.type}`}>
                      {entry.type === "expense" ? "-" : ""}৳{entry.amount.toLocaleString()}
                    </span>
                    {entry.type === "due" && !entry.paid && (
                      <button
                        type="button"
                        className="ui-icon-btn is-green"
                        title="Mark Paid"
                        onClick={() =>
                          onChange(
                            entries.map((x) =>
                              x.id === entry.id ? { ...x, paid: true, type: "income" } : x
                            )
                          )
                        }
                      >
                        <Check size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="ui-icon-btn"
                      title="Delete"
                      onClick={() => onChange(entries.filter((x) => x.id !== entry.id))}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
