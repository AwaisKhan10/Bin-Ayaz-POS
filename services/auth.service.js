"use client";

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { getFirebaseAuth, getSecondaryAuth } from "@/lib/firebase/client";
import {
  createUserProfile,
  deleteUserProfile,
  fetchUserProfile,
  patchUserProfile,
  subscribeUsers,
  touchLastActive,
} from "@/lib/firebase/users";

let usersUnsub = null;
let authUnsub = null;
let bootstrapped = false;

function stopUsersListener() {
  if (usersUnsub) {
    usersUnsub();
    usersUnsub = null;
  }
}

function startUsersListener() {
  if (usersUnsub) return;
  usersUnsub = subscribeUsers(
    (users) => {
      useDataStore.getState().setUsers(users);
    },
    (error) => {
      console.error("users sync failed", error);
    }
  );
}

function mapAuthError(error) {
  const code = error?.code || "";
  if (
    code === "auth/invalid-credential" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found" ||
    code === "auth/invalid-email"
  ) {
    return "invalid";
  }
  if (code === "auth/user-disabled") return "disabled";
  if (code === "auth/too-many-requests") return "tooMany";
  if (code === "auth/email-already-in-use") return "emailTaken";
  if (code === "auth/weak-password") return "weakPassword";
  if (code === "auth/network-request-failed" || code === "unavailable") return "network";
  if (code === "permission-denied") return "permission";
  if (code === "auth/configuration-not-found") return "config";
  if (code === "auth/unauthorized-domain") return "unauthorizedDomain";
  console.error("auth error", code, error?.message || error);
  return "invalid";
}

export const authService = {
  start() {
    if (bootstrapped || typeof window === "undefined") return () => {};
    bootstrapped = true;
    const auth = getFirebaseAuth();
    authUnsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (!fbUser) {
          stopUsersListener();
          import("@/services/cloud-sync.service").then(({ cloudSyncService }) => cloudSyncService.stop());
          useAuthStore.getState().clearSession();
          useAuthStore.getState().setAuthReady(true);
          return;
        }
        const profile = await fetchUserProfile(fbUser.uid);
        if (!profile) {
          await signOut(auth);
          useAuthStore.getState().clearSession();
          useAuthStore.getState().setAuthReady(true);
          return;
        }
        if (profile.status !== "active") {
          await signOut(auth);
          useAuthStore.getState().clearSession();
          useAuthStore.getState().setAuthReady(true);
          return;
        }
        useAuthStore.getState().setSession(
          { ...profile, lastActiveAt: new Date().toISOString() },
          useAuthStore.getState().remember
        );
        startUsersListener();
        import("@/services/cloud-sync.service")
          .then(({ cloudSyncService }) => cloudSyncService.start())
          .catch((error) => console.error("cloud sync start", error));
        touchLastActive(fbUser.uid);
        useAuthStore.getState().setAuthReady(true);
      } catch (error) {
        console.error("auth bootstrap failed", error);
        useAuthStore.getState().setAuthReady(true);
      }
    });
    return () => {
      if (authUnsub) authUnsub();
      authUnsub = null;
      stopUsersListener();
      bootstrapped = false;
    };
  },

  async login({ email, password, remember = true }) {
    try {
      useAuthStore.getState().setRemember(remember);
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(
        auth,
        String(email).trim().toLowerCase(),
        String(password)
      );
      // Ensure Firestore sees the fresh ID token before profile read.
      await cred.user.getIdToken(true);
      const profile = await fetchUserProfile(cred.user.uid);
      if (!profile) {
        await signOut(auth);
        return { ok: false, error: "noProfile" };
      }
      if (profile.status !== "active") {
        await signOut(auth);
        return { ok: false, error: "disabled" };
      }
      const session = { ...profile, lastActiveAt: new Date().toISOString() };
      useAuthStore.getState().setSession(session, remember);
      startUsersListener();
      import("@/services/cloud-sync.service")
        .then(({ cloudSyncService }) => cloudSyncService.start())
        .catch((error) => console.error("cloud sync start", error));
      touchLastActive(cred.user.uid);
      useDataStore.getState().logActivity({
        userId: profile.id,
        action: "login",
        description: `${profile.name} signed in.`,
      });
      return { ok: true, user: session };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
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
    stopUsersListener();
    import("@/services/cloud-sync.service").then(({ cloudSyncService }) => cloudSyncService.stop());
    try {
      await signOut(getFirebaseAuth());
    } catch {
      // ignore
    }
    useDataStore.getState().setUsers([]);
    useAuthStore.getState().clearSession();
  },

  async sendReset(email) {
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), String(email).trim());
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  },

  async createStaff({ email, password, name, phone, role, status, code }) {
    const secondary = getSecondaryAuth();
    try {
      const cred = await createUserWithEmailAndPassword(secondary, String(email).trim(), password);
      if (name) {
        await updateProfile(cred.user, { displayName: name });
      }
      const profile = await createUserProfile(cred.user.uid, {
        name,
        email: String(email).trim(),
        phone,
        role,
        status,
        code,
      });
      await signOut(secondary);
      const actor = useAuthStore.getState().user;
      useDataStore.getState().logActivity({
        userId: actor?.id,
        action: "user_created",
        description: `Added ${profile.role} ${profile.name}.`,
      });
      return { ok: true, user: profile };
    } catch (error) {
      try {
        await signOut(secondary);
      } catch {
        // ignore
      }
      return { ok: false, error: mapAuthError(error) };
    }
  },

  async updateStaff(id, payload) {
    const actor = useAuthStore.getState().user;
    if (!actor || actor.role !== "owner") return { ok: false, error: "permission" };

    const current = useDataStore.getState().users.find((u) => u.id === id);
    if (!current) return { ok: false, error: "invalid" };

    if (current.role === "owner" && payload.role && payload.role !== "owner") {
      const owners = useDataStore.getState().users.filter((u) => u.role === "owner");
      if (owners.length <= 1) return { ok: false, error: "lastOwner" };
    }

    const nextEmail = String(payload.email || "").trim().toLowerCase();
    const password = String(payload.password || "");
    const emailChanged = Boolean(nextEmail) && nextEmail !== String(current.email || "").trim().toLowerCase();
    const passwordSet = password.length > 0;

    if (passwordSet && password.length < 6) return { ok: false, error: "weakPassword" };

    try {
      if (emailChanged || passwordSet) {
        const token = await getFirebaseAuth().currentUser?.getIdToken(true);
        if (!token) return { ok: false, error: "unauthorized" };
        const { parseAdminCredentials, readAdminCredentials } = await import(
          "@/lib/admin-credentials"
        );
        const serviceAccount = parseAdminCredentials(readAdminCredentials());
        const res = await fetch("/api/admin/update-auth-user", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            uid: id,
            ...(emailChanged ? { email: nextEmail } : {}),
            ...(passwordSet ? { password } : {}),
            ...(serviceAccount ? { serviceAccount } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.error || "server" };
        }
      }

      await patchUserProfile(id, {
        name: payload.name,
        email: nextEmail || current.email,
        phone: payload.phone || "",
        role: payload.role,
        status: payload.status,
        code: payload.code || "",
      });

      if (payload.role) {
        useDataStore.getState().logActivity({
          userId: actor.id,
          action: "permission_changed",
          description: `${payload.name || current.name} updated.`,
        });
      }
      if (passwordSet) {
        useDataStore.getState().logActivity({
          userId: actor.id,
          action: "password_changed",
          description: `Password updated for ${payload.name || current.name}.`,
        });
      }
      if (actor.id === id) {
        useAuthStore.getState().updateUser({
          name: payload.name,
          email: nextEmail || current.email,
          phone: payload.phone || "",
          role: payload.role,
          status: payload.status,
          code: payload.code || "",
        });
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  },

  async removeStaff(id) {
    const actor = useAuthStore.getState().user;
    if (!actor || actor.role !== "owner") return { ok: false, error: "permission" };
    if (actor.id === id) return { ok: false, error: "cannotDeleteSelf" };
    const target = useDataStore.getState().users.find((u) => u.id === id);
    if (!target) return { ok: false, error: "invalid" };
    if (target.role === "owner") {
      const owners = useDataStore.getState().users.filter((u) => u.role === "owner");
      if (owners.length <= 1) return { ok: false, error: "lastOwner" };
    }
    try {
      await deleteUserProfile(id);
      useDataStore.getState().removeUser(id);
      useDataStore.getState().logActivity({
        userId: actor.id,
        action: "user_deleted",
        description: `Permanently deleted ${target.role} ${target.name}.`,
      });
      // Also remove the Firebase Auth login so the account cannot sign in again.
      try {
        const token = await getFirebaseAuth().currentUser?.getIdToken(true);
        if (token) {
          const { parseAdminCredentials, readAdminCredentials } = await import(
            "@/lib/admin-credentials"
          );
          const serviceAccount = parseAdminCredentials(readAdminCredentials());
          await fetch("/api/admin/delete-auth-user", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              uid: id,
              ...(serviceAccount ? { serviceAccount } : {}),
            }),
          });
        }
      } catch (error) {
        console.warn("auth account cleanup skipped", error);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  },
};
