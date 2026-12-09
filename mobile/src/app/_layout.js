import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { SessionProvider, useSession } from "../lib/session";
import { colors } from "../lib/theme";


// Opens the stream when the user taps a go-live notification.
function NotificationTapHandler() {

  const router = useRouter();

  useEffect(() => {

    const open = (response) => {
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const streamId = response.notification.request.content.data?.streamId;
      if (typeof streamId === "string" && /^\d+$/.test(streamId)) {
        router.push({ pathname: "/watch/[id]", params: { id: streamId } });
      }
    };

    // App was opened from a notification while closed.
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        open(response);
        return Notifications.clearLastNotificationResponseAsync?.();
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(open);

    return () => sub.remove();

  }, [router]);

  return null;

}


// Sends first-time users to the "connect to server" screen.
function Gate() {

  const { ready, serverUrl } = useSession();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (ready && !serverUrl && segments[0] !== "connect") {
      router.replace("/connect");
    }
  }, [ready, serverUrl, segments, router]);

  return null;

}


function RootStack() {

  const { ready } = useSession();

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  return (
    <>
      <Gate />
      <NotificationTapHandler />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "700" },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: "slide_from_right",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="connect" options={{ title: "Connect to StreamX" }} />
        <Stack.Screen name="login" options={{ title: "Log in", presentation: "modal" }} />
        <Stack.Screen name="register" options={{ title: "Create account", presentation: "modal" }} />
        <Stack.Screen name="watch/[id]" options={{ title: "Live" }} />
        <Stack.Screen name="channel/[username]" options={{ title: "Channel" }} />
      </Stack>
    </>
  );

}


export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <RootStack />
    </SessionProvider>
  );
}
