import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";
import * as Crypto from "expo-crypto";

import { storage } from "../storage/mmkv";

// Every outbound request gets a unique trace ID for server-side log correlation
const attachRequestId = (
  config: InternalAxiosRequestConfig,
): InternalAxiosRequestConfig => {
  const requestId = Crypto.randomUUID();
  config.headers["X-Request-ID"] = requestId;
  config.headers["X-App-Version"] = "1.0.0"; // Pull from expo-constants in production
  return config;
};

// Attach auth token to every request from storage
const attachAuthToken = (
  config: InternalAxiosRequestConfig,
): InternalAxiosRequestConfig => {
  const token = storage.getString("auth_token");
  if (token) {
    config.headers["Authorization"] = `Bearer ${token}`;
  }
  return config;
};

// Normalise all API errors into a consistent shape before they bubble up
export interface AppError {
  type:
    | "NETWORK" // No connectivity or timeout
    | "AUTH" // 401 — token expired
    | "FORBIDDEN" // 403 — not allowed
    | "VALIDATION" // 422 — bad input
    | "CONFLICT" // 409 — duplicate/conflict
    | "SERVER" // 5xx — server side
    | "CLIENT" // Other 4xx
    | "UNKNOWN";
  message: string;
  httpStatus?: number;
  serverMessage?: string;
  retryable: boolean; // Informs queue processor retry logic
}

const normaliseError = (error: AxiosError): AppError => {
  if (!error.response) {
    // Network error or timeout — we do not know if the server processed this
    return {
      type: "NETWORK",
      message: "Network error — request did not reach the server",
      retryable: true,
    };
  }

  const status = error.response.status;
  const serverMessage = (error.response.data as any)?.message;

  if (status === 401) {
    return {
      type: "AUTH",
      message: "Session expired",
      httpStatus: 401,
      retryable: false,
    };
  }
  if (status === 403) {
    return {
      type: "FORBIDDEN",
      message: "Not authorised",
      httpStatus: 403,
      retryable: false,
    };
  }
  if (status === 409) {
    return {
      type: "CONFLICT",
      message: serverMessage ?? "Duplicate transfer detected",
      httpStatus: 409,
      serverMessage,
      retryable: false, // Conflict = definitive — do not retry
    };
  }
  if (status === 422) {
    return {
      type: "VALIDATION",
      message: serverMessage ?? "Transfer rejected",
      httpStatus: 422,
      serverMessage,
      retryable: false,
    };
  }
  if (status >= 400 && status < 500) {
    return {
      type: "CLIENT",
      message: serverMessage ?? "Bad request",
      httpStatus: status,
      retryable: false,
    };
  }
  if (status >= 500) {
    return {
      type: "SERVER",
      message: "Server error",
      httpStatus: status,
      retryable: true,
    };
  }

  return {
    type: "UNKNOWN",
    message: "Unknown error",
    httpStatus: status,
    retryable: true,
  };
};

// ─── Factory ──────────────────────────────────────────────────────────────────

export function createApiClient(baseURL: string): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout: 15000,
    headers: { "Content-Type": "application/json" },
  });

  // Request interceptors — run in order
  client.interceptors.request.use(attachAuthToken);
  client.interceptors.request.use(attachRequestId);

  // Response interceptor — normalise all errors
  client.interceptors.response.use(
    (response) => response, // Pass through successes untouched
    (error: AxiosError) => {
      const appError = normaliseError(error);

      // Log every failure with its request ID for tracing
      const requestId = error.config?.headers?.["X-Request-ID"];
      console.error(
        `[API Error] ${appError.type} | RequestID: ${requestId} | ${appError.message}`,
      );

      // 401 — clear stored token, redirect to login
      if (appError.type === "AUTH") {
        storage.remove("auth_token");
        // In a real app: navigationRef.navigate('Login')
      }

      // Reject with our normalised error shape — queue processor reads appError.retryable
      return Promise.reject(appError);
    },
  );

  return client;
}

// TODO
export const apiClient = createApiClient("https://api.yourapp.com");
