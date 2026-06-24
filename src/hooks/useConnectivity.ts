import * as React from "react";
import { AppState } from "react-native";
import * as Network from "expo-network";

export type ConnectivityLevel = "offline" | "poor" | "fair" | "good";

// google.com/generate_204 is a purpose-built connectivity check endpoint:
// returns HTTP 204 with no body — used internally by Android for the same purpose.
const PROBE_URL = "https://www.google.com/generate_204";
const PROBE_TIMEOUT_MS = 8000;
const LISTENER_DEBOUNCE_MS = 300;

async function measureLatencyMs(): Promise<number | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const start = Date.now();

  try {
    await fetch(PROBE_URL, { method: "HEAD", signal: controller.signal });
    return Date.now() - start;
  } catch {
    return null; // Timeout or error — treat as no signal
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Runs the latency probe and maps the result to a ConnectivityLevel.
 *
 * Thresholds are approximate generation proxies:
 *   null          → probe failed         → offline
 *   > 3000 ms     → 2G territory         → poor
 *   > 1000 ms     → 3G territory         → fair
 *   ≤ 1000 ms     → 4G / LTE             → good
 */
async function probeLevel(): Promise<ConnectivityLevel> {
  const latency = await measureLatencyMs();
  if (latency === null) return "offline";
  if (latency > 3000) return "poor";
  if (latency > 1000) return "fair";
  return "good";
}

// NetworkStateType values from expo-network:
//   NONE, UNKNOWN, CELLULAR, WIFI, BLUETOOTH, ETHERNET, WIMAX, VPN, OTHER
const resolveLevel = async (
  state: Network.NetworkState,
): Promise<ConnectivityLevel> => {
  if (state.isConnected !== true || state.isInternetReachable !== true) {
    return "offline";
  }

  switch (state.type) {
    // Probe to determine actual quality
    case Network.NetworkStateType.WIFI:
    case Network.NetworkStateType.ETHERNET:
    case Network.NetworkStateType.CELLULAR: // No generation info available
    case Network.NetworkStateType.BLUETOOTH: // Tethering — can be slow
    case Network.NetworkStateType.VPN: // Real type is hidden
    case Network.NetworkStateType.UNKNOWN: // OS in transition
      return probeLevel();

    // Legacy broadband wireless — rarely seen, conservatively rated
    case Network.NetworkStateType.WIMAX:
      return "fair";

    // Explicit no-connection — shouldn't reach here after the gate above,
    // but handle it explicitly rather than fall through to default
    case Network.NetworkStateType.NONE:
      return "offline";

    // Future-proof: probe anything the current enum doesn't recognise
    default:
      return probeLevel();
  }
};

export function useConnectivity() {
  const [level, setLevel] = React.useState<ConnectivityLevel>("good");
  const [isOnline, setIsOnline] = React.useState(true);

  // Prevents concurrent probes — if a check is already in flight, new
  // triggers are dropped rather than queued
  const isChecking = React.useRef(false);

  // Tracks mount state so async completions don't setState after unmount
  const isMounted = React.useRef(true);

  // Debounce timer for the network listener
  const debounceTimer = React.useRef<ReturnType<typeof setTimeout>>(null);

  // Register isMounted lifecycle — runs once, tears down on unmount
  React.useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const check = React.useCallback(async () => {
    // Drop if a probe is already running
    if (isChecking.current) return;
    isChecking.current = true;

    try {
      const state = await Network.getNetworkStateAsync();
      const resolved = await resolveLevel(state);

      // Guard against unmounted component — async probe may complete
      // after the component has been torn down
      if (isMounted.current) {
        setLevel(resolved);
        setIsOnline(resolved !== "offline");
      }
    } finally {
      isChecking.current = false;
    }
  }, []);

  /**
   * Debounced wrapper for the network listener.
   * On flaky connections the OS can fire dozens of events per second.
   * We wait for LISTENER_DEBOUNCE_MS of silence before running a probe
   * so we act on the stable state rather than every intermediate event.
   */
  const scheduleCheck = React.useCallback(() => {
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(check, LISTENER_DEBOUNCE_MS);
  }, [check]);

  React.useEffect(() => {
    check();

    // ── 2. Subscribe to OS network changes ───────────────────────────────
    // Toggle, Wi-Fi connect/disconnect, cellular handoff, etc.
    // scheduleCheck debounces rapid bursts before triggering a probe.
    const networkSub = Network.addNetworkStateListener(scheduleCheck);

    // ── 3. Re-check on foreground resume ─────────────────────────────────
    // isInternetReachable can lag behind connectivity events. A fresh
    // check when the app returns to the foreground catches any stale
    // state that accumulated while the app was backgrounded.
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") check();
    });

    // ── Cleanup ───────────────────────────────────────────────────────────
    return () => {
      clearTimeout(debounceTimer.current); // cancel any pending debounce
      networkSub.remove();
      appStateSub.remove();
    };
  }, [check, scheduleCheck]);

  return { level, isOnline, recheck: check };
}
