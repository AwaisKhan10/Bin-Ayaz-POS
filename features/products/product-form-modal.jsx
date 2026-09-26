"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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

const empty = {
  name: "",
  articleNumber: "",
  barcode: "",
  categoryId: "cat_jackets",
  brand: "Bin Ayaz",
  color: "",
  size: "",
  costPrice: 0,
  salePrice: 0,
  stock: 0,
  lowStockThreshold: 5,
  description: "",
  status: "active",
};

export function ProductFormModal({ editing, onClose, onSaved }) {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const products = useDataStore((s) => s.products);
  const categories = useDataStore((s) => s.categories);
  const showCost = canViewCostPrice(role);
  const form = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: empty,
  });

  useEffect(() => {
    if (!editing) return;
    if (editing === "new") {
      form.reset(empty);
      return;
    }
    const current = productService.get(editing);
    form.reset(current ?? empty);
  }, [editing, form, products]);

  const onSubmit = (values) => {
    const taken = products.some(
      (p) =>
        p.articleNumber.toLowerCase() === values.articleNumber.toLowerCase() &&
        p.id !== editing
    );
    if (taken) {
      toast.error(t("validation.articleTaken"));
      return;
    }
    const saved =
      editing === "new" ? productService.create(values) : productService.update(editing, values);
    toast.success(editing === "new" ? t("products.created") : t("products.updated"));
    onClose?.();
    onSaved?.(saved);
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
          ["color", "products.color"],
          ["size", "products.size"],
        ].map(([name, label]) => (
          <Field
            key={name}
            label={t(label)}
            error={form.formState.errors[name] ? t(form.formState.errors[name].message) : ""}
          >
            <Input {...form.register(name)} />
          </Field>
        ))}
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
        <Field label={t("products.stock")}>
          <Input type="number" {...form.register("stock")} />
        </Field>
        <Field label={t("products.threshold")}>
          <Input type="number" {...form.register("lowStockThreshold")} />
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
