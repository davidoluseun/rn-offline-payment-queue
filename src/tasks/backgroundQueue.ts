import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { processQueue } from "../services/queueService";
import { Platform } from "react-native";

const BACKGROUND_FETCH_TASK = "PROCESS_TRANSFER_QUEUE";

// Task definition must be at module level — called during JS load, not at runtime
TaskManager.defineTask(BACKGROUND_FETCH_TASK, async () => {
  try {
    await processQueue();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerBackgroundQueue(): Promise<void> {
  await BackgroundTask.registerTaskAsync(BACKGROUND_FETCH_TASK, {
    minimumInterval: 60, // Every 60s at minimum (OS may throttle further)
  });

  console.log("[BackgroundTask] Registered", Platform.OS);
}
