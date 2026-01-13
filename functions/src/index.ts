import * as admin from "firebase-admin";
import * as functions from "firebase-functions";
import { ingestSession } from "./handlers/ingestSession";
import { validateSessionEvent } from "./helpers/validation.js";

admin.initializeApp();

export const ingestSessionEvent = functions.https.onRequest(
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send({ error: "Method not allowed" });
      return;
    }

    const validation = validateSessionEvent(req.body);
    if (!validation.valid) {
      res.status(400).send({ errors: validation.errors });
      return;
    }

    const result = await ingestSession(validation.data!);

    if (result.success) {
      res.status(200).send(result);
    } else {
      res.status(500).send(result);
    }
  }
);
