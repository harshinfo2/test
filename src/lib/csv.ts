import { rupeesInputToPaise } from "./money";
import type { SpiceLevel } from "./types";

export interface ParsedCsvMenuRow {
  category: string;
  name: string;
  description: string;
  pricePaise: number;
  isVeg: boolean;
  spiceLevel: SpiceLevel;
  allergens: string;
  prepMinutes: number | null;
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export function parseMenuCsv(csvText: string): ParsedCsvMenuRow[] {
  const matrix = parseCsvLines(csvText.trim());
  if (matrix.length < 2) return [];

  const headers = matrix[0].map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  const idx = (key: string) => headers.indexOf(key);

  const catIdx = idx("category");
  const nameIdx = idx("name");
  const descIdx = idx("description");
  const priceInrIdx = idx("price_inr") !== -1 ? idx("price_inr") : idx("price");
  const pricePaiseIdx = idx("price_paise");
  const vegIdx = idx("is_veg");
  const spiceIdx = idx("spice_level");
  const allergensIdx = idx("allergens");
  const prepIdx = idx("prep_minutes");

  if (nameIdx === -1) {
    throw new Error("CSV must include a 'name' column.");
  }

  const parsed: ParsedCsvMenuRow[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const cols = matrix[r];
    const name = cols[nameIdx]?.trim();
    if (!name) continue;

    const category = (catIdx !== -1 ? cols[catIdx] : "")?.trim() || "Main Menu";
    const description = descIdx !== -1 ? cols[descIdx] ?? "" : "";

    let pricePaise = 0;
    if (pricePaiseIdx !== -1 && cols[pricePaiseIdx]) {
      pricePaise = Math.max(0, Math.trunc(Number(cols[pricePaiseIdx]) || 0));
    } else if (priceInrIdx !== -1 && cols[priceInrIdx]) {
      pricePaise = rupeesInputToPaise(cols[priceInrIdx]);
    }

    const vegRaw = (vegIdx !== -1 ? cols[vegIdx] : "true").toLowerCase();
    const isVeg = !["false", "0", "no", "non-veg", "nonveg", "n"].includes(vegRaw);

    const spiceRaw = (spiceIdx !== -1 ? cols[spiceIdx] : "mild").toLowerCase();
    const spiceLevel: SpiceLevel = (["none", "mild", "medium", "hot"].includes(spiceRaw)
      ? spiceRaw
      : "mild") as SpiceLevel;

    const allergens = allergensIdx !== -1 ? cols[allergensIdx] ?? "" : "";
    const prepRaw = prepIdx !== -1 ? cols[prepIdx] : "";
    const prepNum = prepRaw ? Math.trunc(Number(prepRaw)) : NaN;
    const prepMinutes = Number.isFinite(prepNum) && prepNum >= 1 ? Math.min(180, prepNum) : null;

    parsed.push({
      category,
      name,
      description,
      pricePaise,
      isVeg,
      spiceLevel,
      allergens,
      prepMinutes,
    });
  }

  return parsed;
}

