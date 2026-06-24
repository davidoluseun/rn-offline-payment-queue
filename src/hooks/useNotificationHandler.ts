import * as React from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";

import { clearBadge } from "../services/notificationService";

interface NotificationHandlerOptions {
  onTransferTap?: (itemId: string, type: string) => void;
}

export function useNotificationHandler({
  onTransferTap,
}: NotificationHandlerOptions = {}) {
  React.useEffect(() => {
    // Fires when a notification arrives while the app is foregrounded
    const notificationListener = Notifications.addNotificationReceivedListener(
      (notification) => {
        console.log(
          "[Notification] Received:",
          notification.request.content.data,
        );
      },
    );

    // Fires when the user taps a notification (from background or killed state)
    const responseListener =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as {
          type: string;
          itemId: string;
        };

        if (data?.itemId && onTransferTap) {
          onTransferTap(data.itemId, data.type);
        }
      });

    // Clear badge when app comes to foreground
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") clearBadge();
    });

    return () => {
      notificationListener.remove();
      responseListener.remove();
      appStateSub.remove();
    };
  }, [onTransferTap]);
}
