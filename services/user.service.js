import { uniqueId } from "@/lib/utils";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { ROLES } from "@/constants/roles";

export const userService = {
  list({ query = "", role = "all", status = "all" } = {}) {
    let items = useDataStore.getState().users;
    if (role !== "all") items = items.filter((u) => u.role === role);
    if (status !== "all") items = items.filter((u) => u.status === status);
    if (query) {
      const q = query.toLowerCase();
      items = items.filter((u) =>
        [u.name, u.email, u.phone, u.code].join(" ").toLowerCase().includes(q)
      );
    }
    return items;
  },

  get(id) {
    return useDataStore.getState().users.find((u) => u.id === id) ?? null;
  },

  normalizeCode(code) {
    return String(code || "").trim();
  },

  findByCode(code) {
    const q = this.normalizeCode(code);
    if (!q) return null;
    return this.salesmen().find((u) => this.normalizeCode(u.code) === q) ?? null;
  },

  isCodeTaken(code, exceptId) {
    const q = this.normalizeCode(code);
    if (!q) return false;
    return this.list({ role: ROLES.SALESMAN }).some(
      (u) => this.normalizeCode(u.code) === q && u.id !== exceptId
    );
  },

  salesmen() {
    return this.list({ role: ROLES.SALESMAN, status: "active" });
  },

  cashiers() {
    return this.list().filter(
      (u) =>
        u.status === "active" &&
        (u.role === ROLES.CASHIER || u.role === ROLES.MANAGER || u.role === ROLES.OWNER)
    );
  },

  shape(payload) {
    const code =
      payload.role === ROLES.SALESMAN ? this.normalizeCode(payload.code) : "";
    return { ...payload, code: code || "" };
  },

  create(payload) {
    const user = {
      ...this.shape(payload),
      id: uniqueId("usr"),
      avatar: null,
      createdAt: new Date().toISOString(),
      lastActiveAt: null,
    };
    useDataStore.getState().upsertUser(user);
    const actor = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: actor?.id,
      action: "user_created",
      description: `Added ${user.role} ${user.name}.`,
    });
    return user;
  },

  update(id, payload) {
    const current = this.get(id);
    if (!current) return null;
    const next = { ...current, ...this.shape({ ...current, ...payload }), id };
    useDataStore.getState().upsertUser(next);
    const actor = useAuthStore.getState().user;
    if (payload.role && payload.role !== current.role) {
      useDataStore.getState().logActivity({
        userId: actor?.id,
        action: "permission_changed",
        description: `${next.name} role changed to ${next.role}.`,
      });
    }
    return next;
  },
};
