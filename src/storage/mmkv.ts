import { createMMKV } from "react-native-mmkv";

export const storage = createMMKV({
  id: "rn-offline-payment-queue",
  encryptionKey: "your-encryption-key-from-env", // Encrypt at rest
});
