export type TransferStatus =
  | "pending" // Waiting for connectivity
  | "processing" // Currently in-flight
  | "confirmed" // Server confirmed success
  | "failed" // Server definitively rejected (4xx, conflict)
  | "reconciliation"; // Retries exhausted — needs human review

export interface TransferPayload {
  amount: number;
  accountNumber: string;
  bankCode: string;
  narration: string;
}

export interface QueueItem {
  id: string;
  idempotencyKey: string; // Server deduplication key — NEVER regenerated on retry
  deviceId: string; // Device fingerprint for conflict detection
  payload: TransferPayload;
  status: TransferStatus;
  retryCount: number;
  maxRetries: number;
  createdAt: number;
  lastAttemptAt: number | null;
  serverReference: string | null;
  errorReason: string | null;
  conflictInfo: string | null; // Populated on 409 — which device conflicted
}
