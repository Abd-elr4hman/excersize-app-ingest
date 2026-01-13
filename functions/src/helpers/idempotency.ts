import { Session } from "../types/session";

export function isAlreadyProcessed(session: Session, eventId: string): boolean {
  return session.processedEventIds.includes(eventId);
}

export function addProcessedEventId(
  session: Session,
  eventId: string
): string[] {
  if (isAlreadyProcessed(session, eventId)) {
    return session.processedEventIds;
  }
  return [...session.processedEventIds, eventId];
}
