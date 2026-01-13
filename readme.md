# Exercise Session Ingest

Idempotent ingest flow for exercise session events using Firebase Functions and Firestore.

## Current Implementation Problems

- The current ingest endpoint sometimes creates duplicate sessions
- Occasionally produces incorrect totals when events arrive out of order

## Better understanding for failure modes

How can duplicate sessions get created ?

- Through lack of unique session identifier.

What can cause incorrect total aggregates?

- It can be caused by multiple request arriving at the same time causing the same time, due to network issues.
- They write on the same document resulting in a race condition, incorrect results.
- It can be caused by requests arriving out of order.

## Key assumptions:

- Each session is edited by one client at a time.

## Proposed Solution

- Make write operations atomic: through the use of transactions, eliminates race condition.
- Introduce a unique event identifier for each upsert operation (eventId).
- Introduce a unique sequence identifer as an absolute source of truth for order of events (sequence).

## Architecture

![alt text](docs/image.png)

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
- Retries use identical payload (same eventId, same, or different sequence)

### Rules

1. **sessionId**: Client generates a unique ID when starting a new workout
2. **sequence**: Starts at 1 for each new session, increments by 1 for each new event
3. **eventId**: Unique per event, but **must stay the same on retry**
4. **metrics**: Only include fields that have new values (partial updates allowed)

### Retry Behavior

- If no response received, retry with **identical payload** (same eventId, same or different sequence)

### What Server Guarantees

- Same eventId processed only once (idempotent)
- Out-of-order arrivals won't corrupt data (higher sequence wins)
- Partial updates won't wipe out other fields

### When does this break ?

- Multi-deviceUser: switches from phone to tablet mid-workout

## How to Run

### Prerequisites

- Node.js (v18 or later)
- npm
- Java (required for Firebase emulators)
- Firebase CLI

```bash
npm install -g firebase-tools
```

Login to Firebase (first time only):

```bash
firebase login
```

### Setup

```bash
# Install functions dependencies
cd functions
npm install

# Return to project root
cd ..
```

### Build

```bash
cd functions
npm run build
cd ..
```

### Run Emulators

```bash
# From project root
firebase emulators:start
```

### Run Tests

In a separate terminal (emulators must be running):

```bash
cd functions
npm test
```

### Manual Testing

You can use the following postman collection including example tests.

[<img src="https://run.pstmn.io/button.svg" alt="Run In Postman" style="width: 128px; height: 32px;">](https://god.gw.postman.com/run-collection/20861561-ee37f946-7269-4815-ac61-0418cca99bb6?action=collection%2Ffork&source=rip_markdown&collection-url=entityId%3D20861561-ee37f946-7269-4815-ac61-0418cca99bb6%26entityType%3Dcollection%26workspaceId%3Db37e8433-698b-42d4-a266-a8790473c7a3)
