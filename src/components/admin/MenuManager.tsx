"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Upload, X } from "lucide-react";
import { formatPaise, paiseToRupeesString, rupeesInputToPaise } from "@/lib/money";
import type { MenuCategory, MenuItem, SpiceLevel } from "@/lib/types";

interface OptionDraft {
  name: string;
  priceRupees: string;
}

export function MenuManager({
  currency,
  categories,
  items,
  onRefresh,
}: {
  currency: string;
  categories: MenuCategory[];
  items: MenuItem[];
  onRefresh: () => Promise<void>;
}) {
  const [catName, setCatName] = useState("");
  const [catPrep, setCatPrep] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  // Item modal state
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [showItemForm, setShowItemForm] = useState(false);

  const [itemCategoryId, setItemCategoryId] = useState(categories[0]?.id ?? "");
  const [itemName, setItemName] = useState("");
  const [itemDesc, setItemDesc] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemPhotoUrl, setItemPhotoUrl] = useState("");
  const [itemIsVeg, setItemIsVeg] = useState(true);
  const [itemSpice, setItemSpice] = useState<SpiceLevel>("mild");
  const [itemAllergens, setItemAllergens] = useState("");
  const [itemPrep, setItemPrep] = useState("");
  const [itemAvailable, setItemAvailable] = useState(true);
  const [itemOptions, setItemOptions] = useState<OptionDraft[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  function openNewItemModal() {
    setEditingItem(null);
    setItemCategoryId(categories[0]?.id ?? "");
    setItemName("");
    setItemDesc("");
    setItemPrice("");
    setItemPhotoUrl("");
    setItemIsVeg(true);
    setItemSpice("mild");
    setItemAllergens("");
    setItemPrep("");
    setItemAvailable(true);
    setItemOptions([]);
    setShowItemForm(true);
  }

  function openEditItemModal(item: MenuItem) {
    setEditingItem(item);
    setItemCategoryId(item.category_id);
    setItemName(item.name);
    setItemDesc(item.description);
    setItemPrice(paiseToRupeesString(item.price_paise));
    setItemPhotoUrl(item.photo_url ?? "");
    setItemIsVeg(item.is_veg);
    setItemSpice(item.spice_level);
    setItemAllergens(item.allergens);
    setItemPrep(item.prep_minutes ? String(item.prep_minutes) : "");
    setItemAvailable(item.is_available);
    setItemOptions(
      (item.item_options ?? []).map((o) => ({
        name: o.name,
        priceRupees: paiseToRupeesString(o.price_paise),
      }))
    );
    setShowItemForm(true);
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy("add-cat");
    try {
      const nextSort = categories.reduce((m, c) => Math.max(m, c.sort_order), 0) + 1;
      await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          sort_order: nextSort,
          default_prep_minutes: catPrep ? parseInt(catPrep, 10) : null,
        }),
      });
      setCatName("");
      setCatPrep("");
      await onRefresh();
    } finally {
      setBusy(null);
    }
  }

  async function toggleCategoryVisibility(cat: MenuCategory) {
    setBusy(cat.id);
    try {
      await fetch(`/api/admin/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_visible: !cat.is_visible }),
      });
      await onRefresh();
    } finally {
      setBusy(null);
    }
  }

  async function updateCategoryPrep(cat: MenuCategory, prepStr: string) {
    const val = prepStr.trim() ? parseInt(prepStr, 10) : null;
    await fetch(`/api/admin/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ default_prep_minutes: val }),
    });
    await onRefresh();
  }

  async function moveCategory(index: number, dir: -1 | 1) {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const a = categories[index];
    const b = categories[targetIdx];
    await Promise.all([
      fetch(`/api/admin/categories/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sort_order: b.sort_order }),
      }),
      fetch(`/api/admin/categories/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sort_order: a.sort_order }),
      }),
    ]);
    await onRefresh();
  }

  async function toggleItemAvailability(item: MenuItem) {
    setBusy(`avail:${item.id}`);
    try {
      await fetch(`/api/admin/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      await onRefresh();
    } finally {
      setBusy(null);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as { url?: string };
      if (res.ok && data.url) {
        setItemPhotoUrl(data.url);
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save-item");
    try {
      const payload = {
        category_id: itemCategoryId,
        name: itemName.trim(),
        description: itemDesc.trim(),
        price_paise: rupeesInputToPaise(itemPrice),
        photo_url: itemPhotoUrl.trim() || "/menu-placeholder.svg",
        is_veg: itemIsVeg,
        spice_level: itemSpice,
        allergens: itemAllergens.trim(),
        prep_minutes: itemPrep.trim() ? parseInt(itemPrep, 10) : null,
        is_available: itemAvailable,
        options: itemOptions
          .filter((o) => o.name.trim())
          .map((o) => ({
            name: o.name.trim(),
            price_paise: rupeesInputToPaise(o.priceRupees || "0"),
          })),
      };

      const url = editingItem
        ? `/api/admin/items/${editingItem.id}`
        : "/api/admin/items";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setShowItemForm(false);
        await onRefresh();
      }
    } finally {
      setBusy(null);
    }
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-8">
      {/* Categories Section */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">
            Categories &amp; Default Prep Times
          </h2>
          <p className="text-xs text-stone-600">
            Reorder categories, hide entire sections, or set a default prep time (in
            minutes) per category.
          </p>
        </div>

        <form
          onSubmit={handleAddCategory}
          className="rounded-2xl border border-stone-200 bg-white p-4 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              New Category Name
            </label>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Wood-Fired Pizzas"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Default Prep (min)
            </label>
            <input
              type="number"
              min={1}
              max={180}
              value={catPrep}
              onChange={(e) => setCatPrep(e.target.value)}
              placeholder="15"
              className="w-32 rounded-xl border border-stone-300 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy === "add-cat"}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800"
          >
            <Plus className="h-4 w-4" /> Add Category
          </button>
        </form>

        <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
          {categories.map((cat, idx) => (
            <div
              key={cat.id}
              className="p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-stone-900">{cat.name}</span>
                {!cat.is_visible && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-600">
                    Hidden
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="text-[11px] text-stone-500 flex items-center gap-1">
                  Prep min:
                  <input
                    type="number"
                    min={1}
                    max={180}
                    defaultValue={cat.default_prep_minutes ?? ""}
                    onBlur={(e) => updateCategoryPrep(cat, e.target.value)}
                    className="w-16 rounded-lg border border-stone-300 px-2 py-1 text-xs"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => moveCategory(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 rounded-lg border border-stone-200 text-stone-600 disabled:opacity-30"
                  title="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveCategory(idx, 1)}
                  disabled={idx === categories.length - 1}
                  className="p-1.5 rounded-lg border border-stone-200 text-stone-600 disabled:opacity-30"
                  title="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy === cat.id}
                  onClick={() => toggleCategoryVisibility(cat)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  {cat.is_visible ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Hide
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Show
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Menu Items Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900">
              Menu Items ({items.length})
            </h2>
            <p className="text-xs text-stone-600">
              Toggle availability to mark items Sold Out — guest screens update live
              within seconds.
            </p>
          </div>
          <button
            type="button"
            disabled={categories.length === 0}
            onClick={openNewItemModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Add Menu Item
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border bg-white p-3.5 flex gap-3 justify-between ${
                item.is_available ? "border-stone-200" : "border-red-200 bg-red-50/30"
              }`}
            >
              <div className="flex gap-3 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.photo_url || "/menu-placeholder.svg"}
                  alt={item.name}
                  className="w-16 h-16 rounded-xl object-cover border border-stone-100 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        item.is_veg ? "bg-emerald-600" : "bg-red-600"
                      }`}
                    />
                    <h3 className="text-sm font-bold text-stone-900 truncate">
                      {item.name}
                    </h3>
                  </div>
                  <p className="text-xs text-stone-500">
                    {categoryMap.get(item.category_id) ?? "Category"} •{" "}
                    <span className="font-semibold text-stone-800">
                      {formatPaise(item.price_paise, currency)}
                    </span>
                    {item.prep_minutes ? ` • ${item.prep_minutes}m` : ""}
                  </p>
                  {item.allergens && (
                    <p className="text-[11px] text-stone-500 mt-0.5 truncate">
                      Allergens: {item.allergens}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-end justify-between gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy === `avail:${item.id}`}
                  onClick={() => toggleItemAvailability(item)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                    item.is_available
                      ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                      : "bg-red-100 text-red-700 hover:bg-red-200"
                  }`}
                >
                  {item.is_available ? "Available" : "Sold Out"}
                </button>
                <button
                  type="button"
                  onClick={() => openEditItemModal(item)}
                  className="text-xs font-semibold text-orange-600 hover:underline"
                >
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Add/Edit Item Modal */}
      {showItemForm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowItemForm(false)}
        >
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">
                {editingItem ? "Edit Menu Item" : "Add Menu Item"}
              </h3>
              <button
                type="button"
                onClick={() => setShowItemForm(false)}
                className="p-1 text-stone-500 hover:bg-stone-100 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Category
                </label>
                <select
                  value={itemCategoryId}
                  onChange={(e) => setItemCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Item Name
                </label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Price ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="249"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Prep (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={itemPrep}
                  onChange={(e) => setItemPrep(e.target.value)}
                  placeholder="15"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Spice Level
                </label>
                <select
                  value={itemSpice}
                  onChange={(e) => setItemSpice(e.target.value as SpiceLevel)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                >
                  <option value="none">None</option>
                  <option value="mild">Mild</option>
                  <option value="medium">Medium</option>
                  <option value="hot">Hot</option>
                </select>
              </div>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                  <input
                    type="checkbox"
                    checked={itemIsVeg}
                    onChange={(e) => setItemIsVeg(e.target.checked)}
                  />
                  Vegetarian
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                  <input
                    type="checkbox"
                    checked={itemAvailable}
                    onChange={(e) => setItemAvailable(e.target.checked)}
                  />
                  Available
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Allergens
                </label>
                <input
                  type="text"
                  value={itemAllergens}
                  onChange={(e) => setItemAllergens(e.target.value)}
                  placeholder="Dairy, Tree Nuts"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Photo URL or Upload
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={itemPhotoUrl}
                    onChange={(e) => setItemPhotoUrl(e.target.value)}
                    placeholder="/menu-placeholder.svg"
                    className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                  <label className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer hover:bg-stone-50">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingPhoto ? "..." : "Upload"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Add-ons */}
            <div className="space-y-2 border-t border-stone-100 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-700">
                  Optional Add-ons
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setItemOptions((prev) => [...prev, { name: "", priceRupees: "0" }])
                  }
                  className="text-xs font-semibold text-orange-600 hover:underline"
                >
                  + Add Option
                </button>
              </div>
              {itemOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt.name}
                    onChange={(e) =>
                      setItemOptions((prev) =>
                        prev.map((p, i) =>
                          i === idx ? { ...p, name: e.target.value } : p
                        )
                      )
                    }
                    placeholder="Extra Cheese"
                    className="flex-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={opt.priceRupees}
                    onChange={(e) =>
                      setItemOptions((prev) =>
                        prev.map((p, i) =>
                          i === idx ? { ...p, priceRupees: e.target.value } : p
                        )
                      )
                    }
                    placeholder="40"
                    className="w-24 rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setItemOptions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="p-1 text-stone-400 hover:text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowItemForm(false)}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy === "save-item"}
                className="px-5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
              >
                {busy === "save-item" ? "Saving..." : "Save Item"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

