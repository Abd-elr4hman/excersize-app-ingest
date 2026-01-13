import { SessionEventSchema, SessionEvent } from "../types/session";

export interface ValidationResult {
  valid: boolean;
  errors?: string[];
  data?: SessionEvent;
}

export function validateSessionEvent(input: unknown): ValidationResult {
  const result = SessionEventSchema.safeParse(input);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    });

    return { valid: false, errors };
  }

  return { valid: true, data: result.data };
}
