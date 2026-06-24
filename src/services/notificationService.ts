import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";

import { storage } from "../storage/mmkv";
import { QueueItem } from "../types/queue";
import { formatAmount } from "../utils/formatters";

// How notifications appear when the app is foregrounded
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// ─── Token registration ───────────────────────────────────────────────────────

export async function registerForPushNotifications(): Promise<string | null> {
  // Check and request permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    return null;
  }

  // Android requires a notification channel
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("transfers", {
      name: "Transfer Updates",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#059669",
    });
  }

  // Get the Expo push token
  // projectId is required for Expo Go and standalone builds
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
  const token = tokenData.data;

  // Persist the token — send to your backend to associate with the user
  storage.set("expo_push_token", token);

  return token;
}

// ─── Local (in-app) notifications (no server needed for these) ─────────────────────────

export async function notifyTransferConfirmed(item: QueueItem): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Transfer Confirmed",
      body: `₦${formatAmount(item.payload.amount)} to ${item.payload.accountNumber} was successful.`,
      data: {
        type: "TRANSFER_CONFIRMED",
        itemId: item.id,
        reference: item.serverReference,
      },
      // Badge count managed separately — increment on arrival, clear on app open
    },
    trigger: null, // null = send immediately
  });
}

export async function notifyTransferFailed(item: QueueItem): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Transfer Failed",
      body: `₦${formatAmount(item.payload.amount)} to ${item.payload.accountNumber} was rejected. ${item.errorReason ?? ""}`,
      data: {
        type: "TRANSFER_FAILED",
        itemId: item.id,
      },
    },
    trigger: null,
  });
}

export async function notifyTransferReconciliation(
  item: QueueItem,
): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Transfer Needs Attention",
      body: `We could not confirm your transfer of ₦${formatAmount(item.payload.amount)}. Tap to view details.`,
      data: {
        type: "TRANSFER_RECONCILIATION",
        itemId: item.id,
        reference: item.idempotencyKey,
      },
    },
    trigger: null,
  });
}

// ─── Badge management ─────────────────────────────────────────────────────────

export async function incrementBadge(): Promise<void> {
  const current = await Notifications.getBadgeCountAsync();
  await Notifications.setBadgeCountAsync(current + 1);
}

export async function clearBadge(): Promise<void> {
  await Notifications.setBadgeCountAsync(0);
}
