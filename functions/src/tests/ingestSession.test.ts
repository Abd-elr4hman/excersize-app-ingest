import { initializeApp, deleteApp, App } from "firebase-admin/app";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import { ingestSession } from "../handlers/ingestSession";
import { SessionEvent } from "../types/session";

let app: App;
let db: Firestore;

beforeAll(() => {
  process.env.FIRESTORE_EMULATOR_HOST = "localhost:8081";
  app = initializeApp({ projectId: "test-project" });
  db = getFirestore(app);
});

beforeEach(async () => {
  const sessions = await db.collection("sessions").listDocuments();
  await Promise.all(sessions.map((doc) => doc.delete()));
});

afterAll(async () => {
  await deleteApp(app);
});

function createEvent(overrides: Partial<SessionEvent> = {}): SessionEvent {
  return {
    eventId: "evt-1",
    sessionId: "session-123",
    userId: "user-456",
    sequence: 1,
    timestamp: Date.now(),
    metrics: { reps: 10, calories: 50, duration: 120 },
    ...overrides,
  };
}

describe("ingestSession", () => {
  test("happy path: creates new session", async () => {
    const event = createEvent({ sessionId: "happy-path-session" });
    const result = await ingestSession(event);

    expect(result.success).toBe(true);

    const doc = await db.collection("sessions").doc(event.sessionId).get();
    expect(doc.exists).toBe(true);
    expect(doc.data()?.totalReps).toBe(10);
    expect(doc.data()?.totalCalories).toBe(50);
  });

  // Retry duplicate
  // How does this edge case happen?
  // 1. Client sends Event (sequence: 1, eventId: "evt-1")
  // 2. Server receives it
  // 3. Server processes it, writes to Firestore
  // 4. Server sends 200 OK response
  // 5. Response gets lost (network timeout, connection dropped)
  // 6. Client never receives the 200
  // 7. Client thinks it failed
  // 8. Client retries: sends same Event (sequence: 1, eventId: "evt-1") again
  // How to test for proper handeling ?
  // 1. Both event introduces the same update so if both are processed and used to upsert, both will lead to the same result.
  // 2. That is probably a waste of resources why would we issue two identical upserts
  // 3. We should detect identical retries and convieniently not upsert to firestore
  test("retry duplicate: same eventId does not trigger duplicate write", async () => {
    const consoleSpy = jest.spyOn(console, "log");
    const event = createEvent({
      sessionId: "retry-session",
      eventId: "evt-1",
      sequence: 1,
      metrics: { reps: 10 },
    });

    const result1 = await ingestSession(event);
    const result2 = await ingestSession(event);

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("duplicate_detected")
    );

    expect(result1.success).toBe(true);
    expect(result2.success).toBe(true);

    const doc = await db.collection("sessions").doc(event.sessionId).get();
    expect(doc.data()?.totalReps).toBe(10);
    expect(doc.data()?.processedEventIds).toEqual(["evt-1"]); // Only one entry, not two
    consoleSpy.mockRestore();
  });

  // Out of order
  // How does this edge case happen?
  // 1. Client sends Event A (sequence: 1, eventId: "evt-1", reps: 10)
  // 2. Client sends Event B (sequence: 2, eventId: "evt-2", reps: 20)
  // 3. Event B arrives at server first (faster network route, different server, etc.)
  // 4. Server processes Event B: totalReps = 20, lastEventSequence = 2
  // 5. Event A arrives at server late
  // 6. Server sees sequence 1 <= lastEventSequence 2
  // 7. Server skips the data update (would overwrite newer data with older data)
  test("out-of-order: old sequence does not overwrite newer data", async () => {
    const consoleSpy = jest.spyOn(console, "log");
    // Named by intended order, not arrival order
    const event1 = createEvent({
      sessionId: "out-of-order-session",
      eventId: "evt-1",
      sequence: 1,
      metrics: { reps: 10 },
    });
    const event2 = createEvent({
      sessionId: "out-of-order-session",
      eventId: "evt-2",
      sequence: 2,
      metrics: { reps: 20 },
    });

    // Arrive out of order
    await ingestSession(event2); // sequence 2 arrives first
    await ingestSession(event1); // sequence 1 arrives late

    const doc = await db.collection("sessions").doc(event1.sessionId).get();
    expect(doc.data()?.totalReps).toBe(20); // Kept newer value
    expect(doc.data()?.lastEventSequence).toBe(2);
    expect(doc.data()?.processedEventIds).toContain("evt-1");
    expect(doc.data()?.processedEventIds).toContain("evt-2");
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("out_of_order_detected")
    );
  });

  // Partial update
  // How does this edgecase happen ?
  // 1. Client sends Event A (sequence: 1, metrics: { reps: 10, calories: 100, duration: 60 })
  // 2. Server processes Event A: totalReps = 10, totalCalories = 100, totalDuration = 60
  // 3. Client sends Event B (sequence: 2, metrics: { reps: 15 })  // Only reps changed
  // 4. Server processes Event B: totalReps = 15, totalCalories = ???, totalDuration = ???

  test("partial update: only updates provided fields", async () => {
    const event1 = createEvent({
      sessionId: "partial-update-session",
      eventId: "evt-1",
      sequence: 1,
      metrics: { reps: 10, calories: 100, duration: 60 },
    });
    const event2 = createEvent({
      sessionId: "partial-update-session",
      eventId: "evt-2",
      sequence: 2,
      metrics: { reps: 15 }, // Only reps, no calories or duration
    });

    await ingestSession(event1);
    await ingestSession(event2);

    const doc = await db.collection("sessions").doc(event1.sessionId).get();
    expect(doc.data()?.totalReps).toBe(15); // Updated
    expect(doc.data()?.totalCalories).toBe(100); // Preserved
    expect(doc.data()?.totalDuration).toBe(60); // Preserved
  });
});
