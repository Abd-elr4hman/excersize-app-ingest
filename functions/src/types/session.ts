import { z } from "zod";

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

// Schema for incoming events
export const SessionEventSchema = z.object({
  eventId: z.string().min(1),
  sessionId: z.string().min(1),
  userId: z.string().min(1),
  sequence: z.number().int().nonnegative(),
  timestamp: z.number().positive(),
  metrics: z
    .object({
      reps: z.number().nonnegative().optional(),
      calories: z.number().nonnegative().optional(),
      duration: z.number().nonnegative().optional(),
    })
    .optional(),
});

// Infer TypeScript type from schema
export type SessionEvent = z.infer<typeof SessionEventSchema>;
