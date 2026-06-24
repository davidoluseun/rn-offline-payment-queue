import * as React from "react";
import { Text, View } from "react-native";

import { getQueueStats, MAX_QUEUE_SIZE } from "../services/queueService";

export function QueueStatusBar() {
  const [stats, setStats] = React.useState(getQueueStats());

  React.useEffect(() => {
    const interval = setInterval(() => setStats(getQueueStats()), 3000);
    return () => clearInterval(interval);
  }, []);

  const { pending, processing } = stats;
  const active = pending + processing;

  if (active === 0) return null;

  const queueCapacityUsage = active / MAX_QUEUE_SIZE;
  const isWarning = queueCapacityUsage >= 0.7;
  const isCritical = queueCapacityUsage >= 0.9;

  return (
    <View
      className={`px-4 py-1.5 flex-row items-center justify-between ${
        isCritical ? "bg-red-100" : isWarning ? "bg-amber-100" : "bg-gray-50"
      }`}
    >
      <Text
        className={`text-xs font-medium ${
          isCritical
            ? "text-red-700"
            : isWarning
              ? "text-amber-700"
              : "text-gray-500"
        }`}
      >
        {active} transfer{active !== 1 ? "s" : ""} pending
        {isCritical ? " — queue nearly full" : ""}
      </Text>

      {/* Progress bar */}
      <View className="w-20 h-1.5 bg-gray-200 rounded-full overflow-hidden ml-3">
        <View
          className={`h-full rounded-full ${
            isCritical
              ? "bg-red-500"
              : isWarning
                ? "bg-amber-500"
                : "bg-emerald-500"
          }`}
          style={{ width: `${Math.min(queueCapacityUsage * 100, 100)}%` }}
        />
      </View>
    </View>
  );
}
