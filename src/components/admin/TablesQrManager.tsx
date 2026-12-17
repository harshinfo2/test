"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Plus,
  Power,
  RefreshCw,
} from "lucide-react";
import type { DiningTable, TableSession } from "@/lib/types";

export function TablesQrManager({
  restaurantName,
  tables,
  openSessions,
  onRefresh,
}: {
  restaurantName: string;
  tables: DiningTable[];
  openSessions: TableSession[];
  onRefresh: () => Promise<void>;
}) {
  const [newNumber, setNewNumber] = useState(() => {
    const maxNum = tables.reduce((m, t) => Math.max(m, t.number), 0);
    return String(maxNum + 1);
  });
  const [newLabel, setNewLabel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const openSessionByTable = new Set(openSessions.map((s) => s.table_id));

  function getTableUrl(token: string) {
    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    return `${base}/t/${token}`;
  }

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    const num = parseInt(newNumber, 10);
    if (!Number.isFinite(num) || num < 1) return;
    setBusy("add");
    try {
      const res = await fetch("/api/admin/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          number: num,
          label: newLabel.trim() || `Table ${num}`,
        }),
      });
      if (res.ok) {
        setNewNumber(String(num + 1));
        setNewLabel("");
        await onRefresh();
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleActive(table: DiningTable) {
    setBusy(table.id);
    try {
      await fetch(`/api/admin/tables/${table.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !table.is_active }),
      });
      await onRefresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleRenameSave(tableId: string) {
    if (!editLabel.trim()) return;
    setBusy(tableId);
    try {
      await fetch(`/api/admin/tables/${tableId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: editLabel.trim() }),
      });
      setEditingId(null);
      await onRefresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleRegenerateToken(table: DiningTable) {
    if (!confirm(`Generate a new QR code for ${table.label}? Old printed QR codes for this table will stop working.`)) {
      return;
    }
    setBusy(table.id);
    try {
      await fetch(`/api/admin/tables/${table.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerate_token: true }),
      });
      await onRefresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleCloseSession(table: DiningTable) {
    setBusy(`close:${table.id}`);
    try {
      const res = await fetch(`/api/admin/tables/${table.id}/close-session`, {
        method: "POST",
      });
      if (res.ok) {
        setMessage(`Closed active session for ${table.label}.`);
        await onRefresh();
      }
    } finally {
      setBusy(null);
    }
  }

  async function downloadPng(table: DiningTable) {
    const url = getTableUrl(table.qr_token);
    const dataUrl = await QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
    });
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${table.label.toLowerCase().replace(/\s+/g, "-")}-qr.png`;
    link.click();
  }

  async function downloadPrintablePdf() {
    setBusy("pdf");
    try {
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const cols = 2;
      const rows = 3;
      const perPage = cols * rows;
      const cellW = 85;
      const cellH = 82;
      const startX = 16;
      const startY = 22;

      for (let i = 0; i < tables.length; i++) {
        if (i > 0 && i % perPage === 0) {
          doc.addPage();
        }
        const idxOnPage = i % perPage;
        if (idxOnPage === 0) {
          doc.setFontSize(14);
          doc.text(`${restaurantName} — Table QR Codes`, 16, 14);
        }

        const table = tables[i];
        const col = idxOnPage % cols;
        const row = Math.floor(idxOnPage / cols);
        const x = startX + col * (cellW + 8);
        const y = startY + row * (cellH + 6);

        doc.setDrawColor(214, 211, 209);
        doc.roundedRect(x, y, cellW, cellH, 4, 4);

        const qrDataUrl = await QRCode.toDataURL(getTableUrl(table.qr_token), {
          width: 400,
          margin: 1,
        });
        doc.addImage(qrDataUrl, "PNG", x + 15, y + 6, 55, 55);

        doc.setFontSize(15);
        doc.setFont("helvetica", "bold");
        doc.text(table.label || `Table ${table.number}`, x + cellW / 2, y + 68, {
          align: "center",
        });

        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.text("Scan to view menu & order", x + cellW / 2, y + 75, {
          align: "center",
        });
      }

      doc.save(`${restaurantName.toLowerCase().replace(/\s+/g, "-")}-table-qrs.pdf`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">Tables &amp; QR Codes</h2>
          <p className="text-xs text-stone-600">
            Every table has a unique random 40+ character QR token. Print the PDF sheet
            or download individual PNGs.
          </p>
        </div>
        <button
          type="button"
          disabled={busy === "pdf" || tables.length === 0}
          onClick={downloadPrintablePdf}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 disabled:opacity-50"
        >
          <FileText className="h-4 w-4" />
          {busy === "pdf" ? "Generating PDF..." : "Download Printable QR PDF"}
        </button>
      </div>

      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{message}</span>
        </div>
      )}

      {/* Add Table Form */}
      <form
        onSubmit={handleAddTable}
        className="rounded-2xl border border-stone-200 bg-white p-4 flex flex-wrap items-end gap-3"
      >
        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Table #
          </label>
          <input
            type="number"
            min={1}
            required
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            className="w-24 rounded-xl border border-stone-300 px-3 py-2 text-xs"
          />
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="block text-xs font-semibold text-stone-700 mb-1">
            Label (optional)
          </label>
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={`Table ${newNumber || 11}`}
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={busy === "add"}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> Add Table
        </button>
      </form>

      {/* Table Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tables.map((table) => {
          const isOpen = openSessionByTable.has(table.id);
          return (
            <div
              key={table.id}
              className={`rounded-2xl border p-4 bg-white space-y-3 ${
                table.is_active ? "border-stone-200" : "border-stone-200 opacity-70"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  {editingId === table.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        className="rounded-lg border border-stone-300 px-2 py-1 text-xs w-32"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameSave(table.id)}
                        className="px-2 py-1 rounded-lg bg-stone-900 text-white text-xs font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-stone-900">
                        {table.label}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(table.id);
                          setEditLabel(table.label);
                        }}
                        className="text-[11px] text-orange-600 hover:underline"
                      >
                        Rename
                      </button>
                    </div>
                  )}
                  <p className="text-[11px] text-stone-500 font-mono mt-0.5 truncate max-w-[210px]">
                    {table.qr_token}
                  </p>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    table.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-stone-200 text-stone-600"
                  }`}
                >
                  {table.is_active ? "Active" : "Off"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPng(table)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Download className="h-3.5 w-3.5" /> PNG
                </button>
                <a
                  href={`/t/${table.qr_token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open
                </a>
                <button
                  type="button"
                  disabled={busy === table.id}
                  onClick={() => handleToggleActive(table)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Power className="h-3.5 w-3.5" />
                  {table.is_active ? "Turn Off" : "Turn On"}
                </button>
                <button
                  type="button"
                  disabled={busy === table.id}
                  onClick={() => handleRegenerateToken(table)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50"
                  title="Regenerate QR Token"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>

              {isOpen && (
                <div className="pt-2 border-t border-stone-100 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-orange-700">
                    Open Guest Session
                  </span>
                  <button
                    type="button"
                    disabled={busy === `close:${table.id}`}
                    onClick={() => handleCloseSession(table)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                  >
                    Settle &amp; Close Table
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

