import { Text, View } from "react-native";

import { ConnectivityLevel, useConnectivity } from "../hooks/useConnectivity";

const config: Record<
  ConnectivityLevel,
  { message: string; className: string } | null
> = {
  offline: {
    message:
      "No internet — transfers will be queued and sent when you reconnect",
    className: "bg-red-600",
  },
  poor: {
    message: "Slow connection — transfers may take longer than usual",
    className: "bg-amber-500",
  },
  fair: null,
  good: null,
};

export function ConnectivityBanner() {
  const { level } = useConnectivity();
  const banner = config[level];

  if (!banner) return null;

  return (
    <View className={`px-4 py-2 ${banner.className}`}>
      <Text className="text-white text-xs text-center font-medium">
        {banner.message}
      </Text>
    </View>
  );
}
