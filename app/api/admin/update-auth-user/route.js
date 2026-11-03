import { NextResponse } from "next/server";
import { firebaseConfig } from "@/lib/firebase/config";
import { getAdminAuth, getAdminAuthFromServiceAccount, getAdminDb } from "@/lib/firebase/admin";

async function lookupToken(idToken) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  return data?.users?.[0] || null;
}

async function resolveCallerRole(idToken, callerUid) {
  const adminDb = getAdminDb();
  if (adminDb) {
    const snap = await adminDb.collection("users").doc(callerUid).get();
    return snap.exists ? snap.data()?.role : null;
  }
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/users/${callerUid}`,
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  if (!res.ok) return null;
  const doc = await res.json();
  return doc?.fields?.role?.stringValue || null;
}

export async function POST(request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!idToken) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const uid = String(body?.uid || "").trim();
    const email = body?.email != null ? String(body.email).trim().toLowerCase() : "";
    const password = body?.password != null ? String(body.password) : "";
    if (!uid) {
      return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
    }
    if (!email && !password) {
      return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
    }
    if (password && password.length < 6) {
      return NextResponse.json({ ok: false, error: "weakPassword" }, { status: 400 });
    }

    const caller = await lookupToken(idToken);
    if (!caller?.localId) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const role = await resolveCallerRole(idToken, caller.localId);
    if (role !== "owner") {
      return NextResponse.json({ ok: false, error: "permission" }, { status: 403 });
    }

    const adminAuth =
      getAdminAuth() || getAdminAuthFromServiceAccount(body?.serviceAccount);
    if (!adminAuth) {
      return NextResponse.json({ ok: false, error: "admin_not_configured" }, { status: 503 });
    }

    const patch = {};
    if (email) patch.email = email;
    if (password) patch.password = password;
    await adminAuth.updateUser(uid, patch);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = error?.code || "";
    if (code === "auth/email-already-exists") {
      return NextResponse.json({ ok: false, error: "emailTaken" }, { status: 409 });
    }
    if (code === "auth/invalid-password" || code === "auth/weak-password") {
      return NextResponse.json({ ok: false, error: "weakPassword" }, { status: 400 });
    }
    if (code === "auth/user-not-found") {
      return NextResponse.json({ ok: false, error: "invalid" }, { status: 404 });
    }
    console.error("update-auth-user", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
