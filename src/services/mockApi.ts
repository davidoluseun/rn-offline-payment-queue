const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

export interface TransferPayload {
  amount: number;
  accountNumber: string;
  bankCode: string;
  narration: string;
  idempotencyKey: string;
  deviceId?: string; // Used for conflict detection
}

export interface TransferResult {
  reference: string;
  status: "success";
  processedAt: string;
  processedByDevice?: string; // Which device originally submitted this
}

// Simulate server-side idempotency store
const processedKeys = new Map<string, TransferResult>();

// Simulate server-side device lock store
// Maps accountNumber+amount+window → deviceId that "owns" that request
const deviceLocks = new Map<string, string>();

let callCount = 0;

export async function mockSubmitTransfer(
  payload: TransferPayload,
): Promise<TransferResult> {
  // Simulates a network delay between 1.5 and 2.5 seconds
  await delay(1500 + Math.floor(Math.random() * 1001));

  // Idempotency check: same key always returns same result, no double processing
  if (processedKeys.has(payload.idempotencyKey)) {
    console.log(`[MockAPI] Idempotency hit — returning cached result`);
    return processedKeys.get(payload.idempotencyKey)!;
  }

  callCount++;

  // Simulate 20% timeout
  if (callCount % 5 === 0) {
    throw new Error("NETWORK_TIMEOUT");
  }

  // Simulate 10% server error (5xx)
  if (callCount % 10 === 0) {
    const err = Object.assign(new Error("Internal server error"), {
      response: {
        status: 500,
        data: { message: "Server error, please retry" },
      },
    });
    throw err;
  }

  // Simulate 5% definitive rejection (invalid account — do NOT retry)
  if (callCount % 20 === 0) {
    const err = Object.assign(new Error("Invalid account"), {
      response: {
        status: 422,
        data: { message: "Account number is invalid or does not exist" },
      },
    });
    throw err;
  }

  // Conflict check: same amount + account within 60s window from different device
  const windowKey = `${payload.accountNumber}-${payload.amount}-${Math.floor(Date.now() / 60000)}`;
  const lockOwner = deviceLocks.get(windowKey);

  if (lockOwner && lockOwner !== payload.deviceId) {
    const err = Object.assign(new Error("Duplicate transfer detected"), {
      response: {
        status: 409,
        data: {
          message:
            "A transfer with the same amount to this account was recently submitted from another device",
          conflictingDevice: lockOwner,
        },
      },
    });
    throw err;
  }

  if (payload.deviceId) {
    deviceLocks.set(windowKey, payload.deviceId);
    // Auto-clear lock after 60s
    setTimeout(() => deviceLocks.delete(windowKey), 60000);
  }

  const result: TransferResult = {
    reference: `TXN-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    status: "success",
    processedAt: new Date().toISOString(),
    processedByDevice: payload.deviceId,
  };

  processedKeys.set(payload.idempotencyKey, result);
  return result;
}
