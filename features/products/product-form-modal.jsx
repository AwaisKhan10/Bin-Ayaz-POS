"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { productService } from "@/services/product.service";
import { productSchema } from "@/schemas/forms";
import { canViewCostPrice } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { editableMatrix, groupedStock, matrixFor, totalStock } from "@/lib/variants";

const COLOR_PRESETS = ["Black", "White", "Navy", "Charcoal", "Brown", "Olive", "Grey", "Beige", "Maroon", "Burgundy", "Camel", "Ivory"];
const SIZE_PRESETS = ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "One Size"];
const MAX_IMAGES = 6;

const empty = {
  name: "",
  articleNumber: "",
  barcode: "",
  categoryId: "cat_jackets",
  brand: "Bin Ayaz",
  color: "Black",
  size: "M",
  costPrice: 0,
  salePrice: 0,
  stock: 0,
  lowStockThreshold: 5,
  description: "",
  status: "active",
};

function splitList(value, list) {
  if (Array.isArray(list) && list.length) return list.map((item) => String(item).trim()).filter(Boolean);
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function uniqueLabels(items) {
  const seen = new Set();
  const next = [];
  for (const item of items) {
    const label = String(item || "").trim().replace(/\s+/g, " ");
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    next.push(label);
  }
  return next;
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode"));
      img.onload = () => {
        const max = 960;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function MultiValueField({ label, hint, placeholder, addLabel, values, suggestions, onChange, error }) {
  const [draft, setDraft] = useState("");

  const add = (raw) => {
    const labelText = String(raw || "").trim().replace(/\s+/g, " ");
    if (!labelText) return;
    onChange(uniqueLabels([...values, labelText]));
    setDraft("");
  };

  const remove = (item) => {
    onChange(values.filter((value) => value.toLowerCase() !== item.toLowerCase()));
  };

  const selected = new Set(values.map((value) => value.toLowerCase()));

  return (
    <Field label={label} error={error}>
      <div className="flex gap-2">
        <Input
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
            }
          }}
        />
        <Button type="button" variant="outline" onClick={() => add(draft)}>
          {addLabel}
        </Button>
      </div>
      <p className="mt-1.5 text-[11px] text-muted">{hint}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {suggestions.map((item) => {
          const on = selected.has(item.toLowerCase());
          return (
            <button
              key={item}
              type="button"
              onClick={() => (on ? remove(item) : add(item))}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs",
                on ? "border-brand bg-brand text-on-brand" : "border-border bg-surface hover:bg-surface-2"
              )}
            >
              {item}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

export function ProductFormModal({ editing, onClose, onSaved }) {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const products = useDataStore((s) => s.products);
  const categories = useDataStore((s) => s.categories);
  const showCost = canViewCostPrice(role);
  const fileRef = useRef(null);
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [cells, setCells] = useState([]);
  const [unsplitHint, setUnsplitHint] = useState(false);
  const [images, setImages] = useState([]);
  const [colorError, setColorError] = useState("");
  const [sizeError, setSizeError] = useState("");
  const form = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: empty,
  });

  useEffect(() => {
    if (!editing) return;
    if (editing === "new") {
      form.reset(empty);
      setColors([]);
      setSizes([]);
      setCells([]);
      setUnsplitHint(false);
      setImages([]);
      setColorError("");
      setSizeError("");
      return;
    }
    const current = productService.get(editing);
    form.reset(current ?? empty);
    const nextColors = splitList(current?.color, current?.colors);
    const nextSizes = splitList(current?.size, current?.sizes);
    setColors(nextColors);
    setSizes(nextSizes);
    setCells(editableMatrix(current, nextColors, nextSizes));
    setUnsplitHint(
      !(Array.isArray(current?.variants) && current.variants.length) &&
        nextColors.length * nextSizes.length > 1 &&
        Number(current?.stock) > 0
    );
    const uploaded = [...(current?.images ?? [])];
    if (current?.image && !uploaded.includes(current.image)) uploaded.unshift(current.image);
    setImages(uploaded.filter((src) => src && !String(src).startsWith("/products/")));
    setColorError("");
    setSizeError("");
  }, [editing, form, products]);

  useEffect(() => {
    form.setValue("stock", totalStock(cells));
  }, [cells, form]);

  const colorSuggestions = useMemo(
    () => uniqueLabels([...COLOR_PRESETS, ...products.flatMap((product) => splitList(product.color, product.colors)), ...colors]),
    [products, colors]
  );
  const sizeSuggestions = useMemo(
    () => uniqueLabels([...SIZE_PRESETS, ...products.flatMap((product) => splitList(product.size, product.sizes)), ...sizes]),
    [products, sizes]
  );

  const onSubmit = (values) => {
    if (!colors.length) {
      setColorError(t("products.needColor"));
      return;
    }
    if (!sizes.length) {
      setSizeError(t("products.needSize"));
      return;
    }
    const taken = products.some(
      (p) =>
        p.articleNumber.toLowerCase() === values.articleNumber.toLowerCase() &&
        p.id !== editing
    );
    if (taken) {
      toast.error(t("validation.articleTaken"));
      return;
    }
    const payload = {
      ...values,
      color: colors.join(", "),
      size: sizes.join(", "),
      colors,
      sizes,
      variants: cells,
      stock: totalStock(cells),
      images,
      image: images[0] ?? null,
    };
    const saved =
      editing === "new" ? productService.create(payload) : productService.update(editing, payload);
    toast.success(editing === "new" ? t("products.created") : t("products.updated"));
    onClose?.();
    onSaved?.(saved);
  };

  const addFiles = async (fileList) => {
    const files = [...(fileList ?? [])].filter((file) => file.type.startsWith("image/"));
    if (!files.length) {
      toast.error(t("products.imageFailed"));
      return;
    }
    const room = MAX_IMAGES - images.length;
    const next = [];
    for (const file of files.slice(0, room)) {
      try {
        next.push(await compressImage(file));
      } catch {
        toast.error(t("products.imageFailed"));
      }
    }
    if (next.length) setImages((current) => [...current, ...next].slice(0, MAX_IMAGES));
  };

  return (
    <Modal
      open={Boolean(editing)}
      onOpenChange={(open) => !open && onClose?.()}
      title={editing === "new" ? t("products.create") : t("products.edit")}
      wide
    >
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)}>
        {[
          ["name", "products.name"],
          ["articleNumber", "products.article"],
          ["barcode", "products.barcode"],
          ["brand", "products.brand"],
        ].map(([name, label]) => (
          <Field
            key={name}
            label={t(label)}
            error={form.formState.errors[name] ? t(form.formState.errors[name].message) : ""}
          >
            <Input {...form.register(name)} />
          </Field>
        ))}
        <MultiValueField
          label={t("products.color")}
          hint={t("products.colorsHint")}
          placeholder={t("products.colorPlaceholder")}
          addLabel={t("products.addValue")}
          values={colors}
          suggestions={colorSuggestions}
          error={colorError}
          onChange={(next) => {
            setColors(next);
            setCells((prev) => matrixFor(next, sizes, prev));
            setColorError("");
            form.setValue("color", next[0] || "Black");
          }}
        />
        <MultiValueField
          label={t("products.size")}
          hint={t("products.sizesHint")}
          placeholder={t("products.sizePlaceholder")}
          addLabel={t("products.addValue")}
          values={sizes}
          suggestions={sizeSuggestions}
          error={sizeError}
          onChange={(next) => {
            setSizes(next);
            setCells((prev) => matrixFor(colors, next, prev));
            setSizeError("");
            form.setValue("size", next[0] || "M");
          }}
        />
        <Field label={t("products.category")}>
          <Select {...form.register("categoryId")}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("products.status")}>
          <Select {...form.register("status")}>
            <option value="active">{t("common.active")}</option>
            <option value="disabled">{t("common.disabled")}</option>
          </Select>
        </Field>
        {showCost ? (
          <Field label={t("products.cost")}>
            <Input type="number" {...form.register("costPrice")} />
          </Field>
        ) : null}
        <Field label={t("products.sale")}>
          <Input type="number" {...form.register("salePrice")} />
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1 text-sm text-secondary">{t("products.stockByVariant")}</p>
          <p className="text-[11px] text-muted">{t("products.stockByVariantHint")}</p>
          {unsplitHint ? <p className="mt-1 text-[11px] text-warning">{t("products.unsplitHint")}</p> : null}
          {colors.length && sizes.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[280px] text-sm">
                <thead>
                  <tr>
                    <th className="px-2 py-1 text-start text-[11px] uppercase text-muted">{t("products.color")}</th>
                    {sizes.map((size) => (
                      <th key={size} className="px-2 py-1 text-start text-[11px] uppercase text-muted">
                        {size}
                      </th>
                    ))}
                    <th className="px-2 py-1 text-start text-[11px] uppercase text-muted">{t("products.stockTotal")}</th>
                  </tr>
                </thead>
                <tbody>
                  {colors.map((color) => {
                    const rowTotal = cells
                      .filter((cell) => cell.color === color)
                      .reduce((sum, cell) => sum + (Number(cell.stock) || 0), 0);
                    return (
                      <tr key={color}>
                        <td className="px-2 py-1 font-medium">{color}</td>
                        {sizes.map((size) => {
                          const cell = cells.find((item) => item.color === color && item.size === size);
                          return (
                            <td key={`${color}-${size}`} className="px-2 py-1">
                              <Input
                                type="number"
                                min={0}
                                className="h-9 w-20"
                                value={cell?.stock ?? 0}
                                onChange={(event) => {
                                  const stock = Math.max(0, Math.floor(Number(event.target.value) || 0));
                                  setCells((prev) =>
                                    prev.map((item) =>
                                      item.color === color && item.size === size ? { ...item, stock } : item
                                    )
                                  );
                                  setUnsplitHint(false);
                                }}
                              />
                            </td>
                          );
                        })}
                        <td className="px-2 py-1 font-semibold">{rowTotal}</td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td className="px-2 py-1 text-muted">{t("products.stockTotal")}</td>
                    {sizes.map((size) => (
                      <td key={size} className="px-2 py-1 font-semibold">
                        {groupedStock(cells, "size").find((item) => item.label === size)?.stock ?? 0}
                      </td>
                    ))}
                    <td className="px-2 py-1 font-display text-base">{totalStock(cells)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">{t("products.stockNeedsVariant")}</p>
          )}
        </div>
        <Field label={t("products.threshold")}>
          <Input type="number" {...form.register("lowStockThreshold")} />
        </Field>
        <Field label={t("products.images")} className="sm:col-span-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
            <ImagePlus className="h-4 w-4" />
            {t("products.addImages")}
          </Button>
          <p className="mt-1.5 text-[11px] text-muted">{t("products.imagesHint")}</p>
          {images.length ? (
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {images.map((src, index) => (
                <div key={`${index}-${src.slice(0, 24)}`} className="relative aspect-square overflow-hidden rounded-[10px] border border-border">
                  <img src={src} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label={t("products.removeImage")}
                    className="absolute end-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white"
                    onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </Field>
        <Field label={t("products.description")} className="sm:col-span-2">
          <Textarea className="sm:col-span-2" {...form.register("description")} />
        </Field>
        <div className="sm:col-span-2 flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={() => onClose?.()}>
            {t("common.cancel")}
          </Button>
          <Button type="submit">{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}
