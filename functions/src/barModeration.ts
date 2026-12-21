import { getAuth, Auth } from "firebase-admin/auth";
import { FieldValue, Firestore, getFirestore } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { ensureContactApp } from "./contact";

type ModerationInput = { barId: string; hidden: boolean; reason: string; expectedHidden: boolean };

export function validateModeration(input: unknown): ModerationInput {
  if (!input || typeof input !== "object") throw new HttpsError("invalid-argument", "La petició no és vàlida.");
  const data = input as Record<string, unknown>;
  if (typeof data.barId !== "string" || !data.barId.trim() || data.barId.length > 255 || data.barId.includes("/")
    || typeof data.hidden !== "boolean" || typeof data.expectedHidden !== "boolean"
    || typeof data.reason !== "string" || data.reason.trim().length < 5 || data.reason.trim().length > 500) {
    throw new HttpsError("invalid-argument", "Selecciona un bar i escriu un motiu de 5 a 500 caràcters.");
  }
  return { barId: data.barId, hidden: data.hidden, reason: data.reason.trim(), expectedHidden: data.expectedHidden };
}

export async function assertBarModerator(auth: Auth, uid: string, claims: Record<string, unknown>): Promise<void> {
  if (claims.barModerator !== true && claims.role !== "admin") throw new HttpsError("permission-denied", "No tens permisos de moderació.");
  const account = await auth.getUser(uid);
  if (account.disabled || !account.emailVerified ||
    (account.customClaims?.barModerator !== true && account.customClaims?.role !== "admin")) {
    throw new HttpsError("permission-denied", "No tens permisos de moderació actius.");
  }
}

export async function moderateBarRecord(db: Firestore, uid: string, input: ModerationInput): Promise<{ hidden: boolean }> {
  const bar = db.collection("bars").doc(input.barId);
  const event = db.collection("barModeration").doc(input.barId).collection("events").doc();
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(bar);
    if (!snapshot.exists) throw new HttpsError("not-found", "Aquest bar ja no existeix.");
    const hidden = snapshot.data()!.moderationHidden === true;
    if (hidden !== input.expectedHidden) throw new HttpsError("aborted", "L’estat del bar ha canviat. Actualitza la llista abans de continuar.");
    if (hidden === input.hidden) return { hidden };
    transaction.update(bar, { moderationHidden: input.hidden, updatedAt: FieldValue.serverTimestamp() });
    transaction.create(event, {
      hidden: input.hidden, previousHidden: hidden, reason: input.reason,
      actorId: uid, createdAt: FieldValue.serverTimestamp(),
    });
    return { hidden: input.hidden };
  });
}

export const moderateBar = onCall({ region: "europe-west1", cors: true, maxInstances: 3 }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Inicia sessió per moderar.");
  const input = validateModeration(request.data);
  try {
    const app = ensureContactApp();
    await assertBarModerator(getAuth(app), request.auth.uid, request.auth.token);
    return await moderateBarRecord(getFirestore(app), request.auth.uid, input);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error("[Moderation] No s’ha pogut actualitzar el bar", error);
    throw new HttpsError("internal", "No s’ha pogut actualitzar el bar. Torna-ho a provar.");
  }
});
