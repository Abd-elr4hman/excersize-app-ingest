## Architecture

### Alternative Solution

Instead of updating aggregates on each event, we store every event as-is and compute the current state on read.

### What We Get for Free

| Concern         | Event Sourcing                      | Pre-computed Aggregates        |
| --------------- | ----------------------------------- | ------------------------------ |
| Idempotency     | Document ID = eventId (automatic)   | Manual processedEventIds check |
| Out-of-order    | Doesn't matter, sorted on read      | Sequence check + tracking      |
| Partial updates | Just store what came, merge on read | `??` fallback logic            |
| Transactions    | Not needed for writes               | Required                       |
| Audit trail     | Built-in (all events stored)        | Lost (only final state)        |

### When to Use Which

| Use Case            | Better Approach         |
| ------------------- | ----------------------- |
| Writes >> Reads     | Event sourcing          |
| Reads >> Writes     | Pre-computed aggregates |
| Need audit trail    | Event sourcing          |
| Simple queries only | Pre-computed aggregates |

## Client-Server Contract

### Example Event Structure

```
{
eventId: string; // Unique per request, same on retry
sessionId: string; // Identifies the workout session
userId: string; // Identifies the user
sequence: number; // Ordering within this session
timestamp: number; // Client clock (for reference only)
metrics?: { // Partial, only include changed fields
reps?: number;
    calories?: number;
    duration?: number;
    }
}

```

### Key assumptions:

- Each session is edited by one client at a time
- Sequence numbers are unique and increasing per session
- Retries use identical payload (same eventId, same sequence)

### Rules

1. **sessionId**: Client generates a unique ID when starting a new workout
2. **sequence**: Starts at 1 for each new session, increments by 1 for each new event
3. **eventId**: Unique per event, but **must stay the same on retry**
4. **metrics**: Only include fields that have new values (partial updates allowed)

### Retry Behavior

- If no response received, retry with **identical payload** (same eventId, same sequence)
- Server will return `{ success: true }` whether it's first attempt or retry

### What Server Guarantees

- Same eventId processed only once (idempotent)
- Out-of-order arrivals won't corrupt data (higher sequence wins)
- Partial updates won't wipe out other fields

### When does this break ?

- Multi-deviceUser: switches from phone to tablet mid-workout
