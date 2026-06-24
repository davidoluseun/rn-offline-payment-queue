import {
  View,
  Text,
  Pressable,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { useState } from "react";
import CurrencyInput from "react-native-currency-input";

import { useConnectivity } from "../hooks/useConnectivity";
import {
  enqueue,
  processQueue,
  MAX_QUEUE_SIZE,
} from "../services/queueService";
import { TransferSchema } from "../schemas/transfer";

export function TransferForm() {
  const { isOnline, level } = useConnectivity();
  const [amount, setAmount] = useState(0);
  const [accountNumber, setAccountNumber] = useState("");
  const [narration, setNarration] = useState("");
  const [loading, setLoading] = useState(false);
  const [queued, setQueued] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSend = async () => {
    setError(null);

    const parsed = TransferSchema.safeParse({
      amount,
      accountNumber,
      narration,
    });

    if (!parsed.success) return setError(parsed.error.issues[0]?.message);

    setLoading(true);

    const transfer = parsed.data;

    const result = await enqueue(
      {
        amount: transfer.amount,
        accountNumber: transfer.accountNumber,
        bankCode: "058",
        narration: transfer.narration || "",
      },
      isOnline,
    );

    setLoading(false);

    if (!result.success) {
      setError(
        result.reason === "OFFLINE_QUEUE_FULL"
          ? `You have too many pending transfers (max ${MAX_QUEUE_SIZE}). Please reconnect to process them first.`
          : "Transfer queue is full. Please wait for pending transfers to complete.",
      );
      return;
    }

    setQueued(true);
    if (isOnline) processQueue();
  };

  if (queued) {
    return (
      <View className="items-center py-8">
        <Text className="text-2xl mb-2">📤</Text>
        <Text className="text-base font-semibold text-gray-800">
          Transfer queued
        </Text>
        <Text className="text-sm text-gray-500 text-center mt-1 px-6">
          {isOnline
            ? "Sending now..."
            : "Will send automatically when you reconnect. You will get a notification when it confirms."}
        </Text>
        <Pressable
          className="mt-6 px-6 py-2 bg-gray-100 rounded-full"
          onPress={() => {
            setQueued(false);
            setAmount(0);
            setAccountNumber("");
            setNarration("");
          }}
        >
          <Text className="text-sm text-gray-600">New transfer</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="px-6 py-4 gap-y-4">
      <View>
        <Text className="text-xs text-gray-500 mb-1 font-medium uppercase tracking-wide">
          Amount (₦)
        </Text>

        <CurrencyInput
          className="border border-gray-200 rounded-xl px-4 py-3 text-base bg-gray-50"
          value={amount}
          onChangeValue={(value) => setAmount(value ?? 0)}
          prefix="₦"
          delimiter=","
          separator="."
          precision={2}
          keyboardType="decimal-pad"
          placeholder="₦0.00"
        />
      </View>

      <View>
        <Text className="text-xs text-gray-500 mb-1 font-medium uppercase tracking-wide">
          Account Number
        </Text>
        <TextInput
          className="border border-gray-200 rounded-xl px-4 py-3 text-base bg-gray-50"
          placeholder="0123456789"
          keyboardType="numeric"
          maxLength={10}
          value={accountNumber}
          onChangeText={setAccountNumber}
        />
      </View>

      <View>
        <Text className="text-xs text-gray-500 mb-1 font-medium uppercase tracking-wide">
          Narration (optional)
        </Text>
        <TextInput
          className="border border-gray-200 rounded-xl px-4 py-3 text-base bg-gray-50"
          placeholder="For rent, Jan 2025"
          value={narration}
          onChangeText={setNarration}
        />
      </View>

      {level === "poor" && (
        <View className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <Text className="text-xs text-amber-700">
            ⚠️ Slow connection detected. Your transfer will be queued and
            retried automatically. You will receive a notification when it
            confirms.
          </Text>
        </View>
      )}

      {error && (
        <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <Text className="text-xs text-red-700">{error}</Text>
        </View>
      )}

      <Pressable
        className={`rounded-2xl py-4 items-center mt-2 ${
          loading ? "bg-gray-300" : "bg-emerald-600"
        }`}
        onPress={handleSend}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text className="text-white font-bold text-base">
            {isOnline ? "Send Money" : "Queue Transfer"}
          </Text>
        )}
      </Pressable>
    </View>
  );
}
