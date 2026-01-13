import * as admin from "firebase-admin";
import { SessionEvent, Session } from "../types/session";

export async function ingestSession(
  event: SessionEvent
): Promise<{ success: boolean; error?: string }> {
  const db = admin.firestore();

  // Minimal validation
  if (!event.eventId || !event.sessionId || !event.userId) {
    return { success: false, error: "Missing required fields" };
  }

  if (typeof event.sequence !== "number" || event.sequence < 0) {
    return { success: false, error: "Invalid sequence number" };
  }

  const sessionRef = db.collection("sessions").doc(event.sessionId);

  await admin.firestore().runTransaction(async (transaction) => {
    const sessionSnap = await transaction.get(sessionRef);

    if (!sessionSnap.exists) {
      // Create new session
      const newSession: Session = {
        sessionId: event.sessionId,
        userId: event.userId,
        startedAt: event.timestamp,
        totalReps: event.metrics?.reps ?? 0,
        totalCalories: event.metrics?.calories ?? 0,
        totalDuration: event.metrics?.duration ?? 0,
        lastEventSequence: event.sequence,
        processedEventIds: [event.eventId],
        updatedAt: Date.now(),
      };
      transaction.set(sessionRef, newSession);
    } else {
      // Update existing session
      const session = sessionSnap.data() as Session;

      // Skip if old event
      if (event.sequence <= session.lastEventSequence) {
        return;
      }

      transaction.update(sessionRef, {
        totalReps: event.metrics?.reps ?? session.totalReps,
        totalCalories: event.metrics?.calories ?? session.totalCalories,
        totalDuration: event.metrics?.duration ?? session.totalDuration,
        lastEventSequence: event.sequence,
        processedEventIds: [...session.processedEventIds, event.eventId],
        updatedAt: Date.now(),
      });
    }
  });

  return { success: true };
}
