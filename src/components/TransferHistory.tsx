import * as React from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";

import { QueueItem, TransferStatus } from "../types/queue";
import { useConnectivity } from "../hooks/useConnectivity";
import { getQueue, processQueue } from "../services/queueService";
import { formatAmount } from "../utils/formatters";

type StatusConfig = {
  label: string;
  dot: string;
  textClass: string;
  bgClass: string;
};

const STATUS_CONFIG: Record<TransferStatus, StatusConfig> = {
  pending: {
    label: "Queued",
    dot: "🕐",
    textClass: "text-amber-700",
    bgClass: "bg-amber-50 border-amber-200",
  },
  processing: {
    label: "Sending...",
    dot: "⏳",
    textClass: "text-blue-700",
    bgClass: "bg-blue-50 border-blue-200",
  },
  confirmed: {
    label: "Confirmed",
    dot: "✅",
    textClass: "text-emerald-700",
    bgClass: "bg-emerald-50 border-emerald-200",
  },
  failed: {
    label: "Failed",
    dot: "❌",
    textClass: "text-red-700",
    bgClass: "bg-red-50 border-red-200",
  },
  reconciliation: {
    label: "Needs Review",
    dot: "⚠️",
    textClass: "text-orange-700",
    bgClass: "bg-orange-50 border-orange-200",
  },
};

function QueueItemCard({ item }: { item: QueueItem }) {
  const statusConfig = STATUS_CONFIG[item.status];

  return (
    <View
      className={`rounded-2xl border px-4 py-4 mb-3 ${statusConfig.bgClass}`}
    >
      <View className="flex-row items-center justify-between mb-1">
        <Text className="text-base font-bold text-gray-900">
          ₦{formatAmount(item.payload.amount)}
        </Text>
        <Text className={`text-xs font-semibold ${statusConfig.textClass}`}>
          {statusConfig.dot} {statusConfig.label}
        </Text>
      </View>

      <Text className="text-xs text-gray-500">
        To: {item.payload.accountNumber}
      </Text>

      {item.payload.narration && (
        <Text className="text-xs text-gray-400 mt-0.5">
          {item.payload.narration}
        </Text>
      )}

      {item.status === "confirmed" && item.serverReference && (
        <Text className="text-xs text-emerald-600 mt-2 font-mono">
          Ref: {item.serverReference}
        </Text>
      )}

      {item.status === "failed" && item.errorReason && (
        <Text className="text-xs text-red-600 mt-2">{item.errorReason}</Text>
      )}

      {/* Conflict detail */}
      {item.status === "failed" && item.conflictInfo && (
        <View className="mt-2 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2">
          <Text className="text-xs text-yellow-800 font-medium">
            ⚠️ Possible duplicate — submitted from another device
          </Text>
          <Text className="text-xs text-yellow-700 mt-1">
            Contact support with ref:{" "}
            {item.idempotencyKey.slice(0, 16).toUpperCase()}
          </Text>
        </View>
      )}

      {/* Reconciliation — most important state to handle carefully */}
      {item.status === "reconciliation" && (
        <View className="mt-2 bg-orange-100 rounded-lg px-3 py-2">
          <Text className="text-xs text-orange-800 font-medium">
            We could not confirm this transfer after {item.retryCount} attempts.
          </Text>
          <Text className="text-xs text-orange-700 mt-1 font-mono">
            Ref: {item.idempotencyKey.slice(0, 16).toUpperCase()}
          </Text>
          <Text className="text-xs text-orange-700 mt-0.5">
            Contact support with this reference. Do not retry manually.
          </Text>
        </View>
      )}

      {item.retryCount > 0 && item.status !== "confirmed" && (
        <Text className="text-xs text-gray-400 mt-1">
          Attempt {item.retryCount + 1} of {item.maxRetries}
        </Text>
      )}
    </View>
  );
}

export function TransferHistory() {
  const [queue, setQueue] = React.useState<QueueItem[]>([]);
  const [refreshing, setRefreshing] = React.useState(false);
  const { isOnline } = useConnectivity();

  const refresh = () => setQueue([...getQueue()].reverse());

  React.useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    if (isOnline) await processQueue();
    refresh();
    setRefreshing(false);
  };

  if (queue.length === 0) {
    return (
      <View className="items-center py-12">
        <Text className="text-4xl mb-3">📭</Text>
        <Text className="text-sm text-gray-400">No transfers yet</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={queue}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <QueueItemCard item={item} />}
      contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    />
  );
}
