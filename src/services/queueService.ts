import * as Crypto from "expo-crypto";
import * as Device from "expo-device";

import {
  incrementBadge,
  notifyTransferConfirmed,
  notifyTransferFailed,
  notifyTransferReconciliation,
} from "./notificationService";
import { AppError } from "./apiClient";
import { storage } from "../storage/mmkv";
import { mockSubmitTransfer } from "./mockApi";
import { QueueItem, TransferPayload } from "../types/queue";

const QUEUE_KEY = "transfer_queue";
export const MAX_QUEUE_SIZE = 20; // Part 10: Queue size limit

// ─── Storage helpers ──────────────────────────────────────────────────────────

export function getQueue(): QueueItem[] {
  const raw = storage.getString(QUEUE_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveQueue(queue: QueueItem[]): void {
  storage.set(QUEUE_KEY, JSON.stringify(queue));
}

export function updateItem(id: string, updates: Partial<QueueItem>): void {
  const queue = getQueue();
  saveQueue(
    queue.map((item) => (item.id === id ? { ...item, ...updates } : item)),
  );
}

export function clearCompleted(): void {
  const queue = getQueue();
  saveQueue(
    queue.filter(
      (item) => item.status === "pending" || item.status === "processing",
    ),
  );
}

// ─── Queue size check ─────────────────────────────────────────────────────────

export function getQueueStats() {
  const queue = getQueue();
  const pending = queue.filter((i) => i.status === "pending").length;
  const processing = queue.filter((i) => i.status === "processing").length;
  const confirmed = queue.filter((i) => i.status === "confirmed").length;
  const failed = queue.filter((i) => i.status === "failed").length;
  const reconciliation = queue.filter(
    (i) => i.status === "reconciliation",
  ).length;
  const total = queue.length;

  return { pending, processing, confirmed, failed, reconciliation, total };
}

export type EnqueueResult =
  | { success: true; item: QueueItem }
  | { success: false; reason: "QUEUE_FULL" | "OFFLINE_QUEUE_FULL" };

// ─── Enqueue with size limit ──────────────────────────────────────────────────

export async function enqueue(
  payload: TransferPayload,
  isOnline: boolean,
): Promise<EnqueueResult> {
  const queue = getQueue();
  const activeItems = queue.filter(
    (i) => i.status === "pending" || i.status === "processing",
  );

  // Hard cap: never allow more than MAX_QUEUE_SIZE pending/processing items
  if (activeItems.length >= MAX_QUEUE_SIZE) {
    return {
      success: false,
      reason: isOnline ? "QUEUE_FULL" : "OFFLINE_QUEUE_FULL",
    };
  }

  const id = Crypto.randomUUID();
  const idempotencyKey = Crypto.randomUUID();
  const deviceId = Device.modelId ?? Device.deviceName ?? "unknown-device";

  const item: QueueItem = {
    id,
    idempotencyKey, // Generated ONCE. Sent on every retry. Never regenerated.
    deviceId,
    payload,
    status: "pending",
    retryCount: 0,
    maxRetries: 3,
    createdAt: Date.now(),
    lastAttemptAt: null,
    serverReference: null,
    errorReason: null,
    conflictInfo: null,
  };

  saveQueue([...queue, item]);
  return { success: true, item };
}

// ─── Backoff ──────────────────────────────────────────────────────────────────

function getBackoffDelay(retryCount: number): number {
  const base = 2000;
  const delay = base * Math.pow(2, retryCount);
  const jitter = Math.random() * 1000;
  return Math.min(delay + jitter, 30000);
}

// ─── Core processor ──────────────────────────────────────────────────────────

const DEFINITIVE_FAILURE_TYPES: AppError["type"][] = [
  "AUTH",
  "FORBIDDEN",
  "VALIDATION",
  "CONFLICT",
  "CLIENT",
];

let isProcessing = false; // Singleton guard

export async function processQueue(): Promise<void> {
  if (isProcessing) return;
  isProcessing = true;

  try {
    const queue = getQueue();
    const pending = queue.filter(
      (item) => item.status === "pending" && item.retryCount < item.maxRetries,
    );

    for (const item of pending) {
      updateItem(item.id, {
        status: "processing",
        lastAttemptAt: Date.now(),
      });

      if (item.retryCount > 0) {
        await new Promise((res) =>
          setTimeout(res, getBackoffDelay(item.retryCount)),
        );
      }

      try {
        const result = await mockSubmitTransfer({
          ...item.payload,
          idempotencyKey: item.idempotencyKey, // Same key every time
          deviceId: item.deviceId,
        });

        updateItem(item.id, {
          status: "confirmed",
          serverReference: result.reference,
        });

        // Notify user — works whether app is foregrounded or backgrounded
        await notifyTransferConfirmed({
          ...item,
          serverReference: result.reference,
        });
        await incrementBadge();
      } catch (error: any) {
        // error is AppError, shaped by Axios interceptor
        const appError = error as AppError;
        const isDefinitive = DEFINITIVE_FAILURE_TYPES.includes(appError.type);

        if (isDefinitive) {
          const conflictInfo =
            appError.type === "CONFLICT"
              ? (appError.serverMessage ?? "Submitted from another device")
              : null;

          updateItem(item.id, {
            status: "failed",
            errorReason: appError.serverMessage ?? appError.message,
            conflictInfo,
          });

          await notifyTransferFailed({
            ...item,
            errorReason: appError.serverMessage ?? appError.message,
          });
          await incrementBadge();
        } else {
          // Network, timeout, 5xx — unknown outcome, retry
          const newRetryCount = item.retryCount + 1;
          const exhausted = newRetryCount >= item.maxRetries;

          updateItem(item.id, {
            status: exhausted ? "reconciliation" : "pending",
            retryCount: newRetryCount,
            errorReason: exhausted
              ? "Could not confirm after maximum retries — please contact support"
              : null,
          });

          if (exhausted) {
            await notifyTransferReconciliation(item);
            await incrementBadge();
          }
        }
      }
    }
  } finally {
    isProcessing = false;
  }
}
