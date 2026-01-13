// What gets stored in Firestore
export interface Session {
  sessionId: string;
  userId: string;
  startedAt: number;
  endedAt?: number;

  // Aggregates
  totalReps: number;
  totalCalories: number;
  totalDuration: number;

  // For idempotency and ordering
  lastEventSequence: number;
  processedEventIds: string[];

  updatedAt: number;
}

// What the mobile client sends
export interface SessionEvent {
  eventId: string;
  sessionId: string;
  userId: string;
  sequence: number;
  timestamp: number;

  metrics?: {
    reps?: number;
    calories?: number;
    duration?: number;
  };
}
