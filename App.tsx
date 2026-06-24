import * as React from "react";
import { StatusBar } from "expo-status-bar";
import { Text, View, Pressable } from "react-native";
import "./src/global.css";

import { registerForPushNotifications } from "./src/services/notificationService";
import { TransferForm } from "./src/components/TransferForm";
import { useConnectivity } from "./src/hooks/useConnectivity";
import { SafeAreaView } from "react-native-safe-area-context";
import { TransferHistory } from "./src/components/TransferHistory";
import { useQueueProcessor } from "./src/hooks/useQueueProcessor";
import { QueueStatusBar } from "./src/components/QueueStatusBar";
import { registerBackgroundQueue } from "./src/tasks/backgroundQueue";
import { ConnectivityBanner } from "./src/components/ConnectivityBanner";
import { useNotificationHandler } from "./src/hooks/useNotificationHandler";

type Tab = "send" | "history";

export default function App() {
  useQueueProcessor();
  const { level } = useConnectivity();
  const [tab, setTab] = React.useState<Tab>("send");
  const [_, setHighlightedItemId] = React.useState<string | null>(null);

  // Handle notification taps — navigate to the tapped transfer
  useNotificationHandler({
    onTransferTap: (itemId, type) => {
      setTab("history");
      setHighlightedItemId(itemId);
      // In a real app with Expo Router/React Navigation: navigate to the specific item
    },
  });

  React.useEffect(() => {
    // Register for push notifications on mount
    registerForPushNotifications().then((token) => {
      console.log("pushToken", token);
      if (token) {
        // Send token to your backend here
      }
    });

    // Register background fetch task
    registerBackgroundQueue();
  }, []);

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      <StatusBar style="auto" />

      <ConnectivityBanner />
      <QueueStatusBar />

      {/* Header */}

      <View className="px-6 pt-6 pb-4 border-b border-gray-100">
        <Text className="text-2xl font-bold text-gray-900">Payments</Text>
        <Text className="text-sm text-gray-400 mt-0.5">
          Network:{" "}
          <Text
            className={
              level === "offline"
                ? "text-red-500"
                : level === "poor"
                  ? "text-amber-500"
                  : "text-emerald-500"
            }
          >
            {level}
          </Text>
        </Text>
      </View>

      {/* Tab bar */}
      <View className="flex-row border-b border-gray-100">
        {(["send", "history"] as Tab[]).map((t) => (
          <Pressable
            key={t}
            className={`flex-1 py-3 items-center border-b-2 ${
              tab === t ? "border-emerald-600" : "border-transparent"
            }`}
            onPress={() => setTab(t)}
          >
            <Text
              className={`text-sm font-medium ${
                tab === t ? "text-emerald-600" : "text-gray-400"
              }`}
            >
              {t === "send" ? "Send Money" : "History"}
            </Text>
          </Pressable>
        ))}
      </View>

      <View className="flex-1">
        {tab === "send" ? <TransferForm /> : <TransferHistory />}
      </View>
    </SafeAreaView>
  );
}
