import { USERS, DEMO_PASSWORD } from "@/mock/users";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";

function users() {
  return useDataStore.getState().users.length
    ? useDataStore.getState().users
    : USERS;
}

export const authService = {
  demoPassword: DEMO_PASSWORD,

  demoUsers() {
    return users().filter((u) => u.status === "active");
  },

  async login({ email, password, remember = true }) {
    const user = users().find(
      (u) => u.email.toLowerCase() === String(email).trim().toLowerCase()
    );
    if (!user || password !== DEMO_PASSWORD) {
      return { ok: false, error: "invalid" };
    }
    if (user.status !== "active") {
      return { ok: false, error: "disabled" };
    }
    const session = { ...user, lastActiveAt: new Date().toISOString() };
    useAuthStore.getState().setSession(session, remember);
    useDataStore.getState().logActivity({
      userId: user.id,
      action: "login",
      description: `${user.name} signed in.`,
    });
    return { ok: true, user: session };
  },

  async loginAs(userId) {
    const user = users().find((u) => u.id === userId);
    if (!user || user.status !== "active") return { ok: false, error: "disabled" };
    const session = { ...user, lastActiveAt: new Date().toISOString() };
    useAuthStore.getState().setSession(session, true);
    return { ok: true, user: session };
  },

  async logout() {
    const user = useAuthStore.getState().user;
    if (user) {
      useDataStore.getState().logActivity({
        userId: user.id,
        action: "logout",
        description: `${user.name} signed out.`,
      });
    }
    useAuthStore.getState().clearSession();
  },
};
