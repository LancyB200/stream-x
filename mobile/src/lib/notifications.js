import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

export const LIVE_CHANNEL_ID = "go-live";

// Show alerts even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});


export async function setupNotificationChannel() {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(LIVE_CHANNEL_ID, {
      name: "Go-live alerts",
      description: "When a channel you follow starts streaming",
      // AndroidImportance is re-exported by expo-notifications; the lint rule can't follow it.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: "#8b5cf6",
    });
  }
}


// Returns true when notifications are allowed.
export async function ensureNotificationPermission() {
  await setupNotificationChannel();
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}


export async function showLiveNotification({ creator, title, category, streamId }) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `🔴 ${creator} is live`,
      body: category ? `${title} · ${category}` : title,
      data: { streamId: String(streamId), title },
    },
    trigger: Platform.OS === "android" ? { channelId: LIVE_CHANNEL_ID } : null,
  });
}
