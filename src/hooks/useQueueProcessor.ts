import * as React from "react";
import * as Network from "expo-network";
import { AppState, AppStateStatus } from "react-native";

import { processQueue } from "../services/queueService";

export function useQueueProcessor() {
  // Track previous online state so we only trigger on offline → online transition
  const wasOnline = React.useRef<boolean | null>(null);

  React.useEffect(() => {
    // 1. On app launch — process any items that survived a kill
    processQueue();

    // 2. Subscribe to network state changes — fires on every connectivity event
    const networkSub = Network.addNetworkStateListener(
      ({ isConnected, isInternetReachable }) => {
        const online = isConnected === true && isInternetReachable === true;
        const justCameOnline = wasOnline.current === false && online === true;
        wasOnline.current = online;

        if (justCameOnline) {
          processQueue();
        }
      },
    );

    // 3. On app foregrounded — catches transfers queued while backgrounded
    const appStateSub = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") processQueue();
      },
    );

    return () => {
      networkSub.remove();
      appStateSub.remove();
    };
  }, []);
}
