import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import Avatar from "../../components/Avatar";
import { Button } from "../../components/ui";
import { useSession } from "../../lib/session";
import { ensureNotificationPermission, showLiveNotification } from "../../lib/notifications";
import { colors } from "../../lib/theme";

function Row({ icon, title, subtitle, right, onPress }) {
  return (
    <Pressable style={styles.row} onPress={onPress} disabled={!onPress}>
      <Ionicons name={icon} size={20} color={colors.text2} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSub} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

export default function Profile() {

  const router = useRouter();
  const { user, loggedIn, serverUrl, alertsEnabled, alertConnected, setAlertsEnabled, signOut } = useSession();
  const [busy, setBusy] = useState(false);

  const toggleAlerts = async (value) => {
    setBusy(true);
    const ok = await setAlertsEnabled(value);
    setBusy(false);
    if (!ok) {
      Alert.alert("Notifications are blocked", "Allow notifications for StreamX in your phone's Settings to get go-live alerts.");
    }
  };

  const testAlert = async () => {
    if (!(await ensureNotificationPermission())) {
      Alert.alert("Notifications are blocked", "Allow notifications for StreamX in your phone's Settings.");
      return;
    }
    await showLiveNotification({ creator: "StreamX", title: "This is how go-live alerts look", category: "Test", streamId: "" });
  };

  const confirmLogout = () =>
    Alert.alert("Log out?", "You'll stop getting go-live alerts on this phone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: signOut },
    ]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>

      {loggedIn ? (
        <View style={styles.account}>
          <Avatar name={user?.username || "?"} size="lg" />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.username}</Text>
            <Text style={styles.email}>{user?.email}</Text>
          </View>
          <Button
            title="Channel"
            variant="secondary"
            onPress={() => router.push({ pathname: "/channel/[username]", params: { username: user?.username } })}
            style={{ height: 38 }}
          />
        </View>
      ) : (
        <View style={styles.account}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>Welcome to StreamX</Text>
            <Text style={styles.email}>Log in to follow channels and chat.</Text>
          </View>
          <Button title="Log in" onPress={() => router.push("/login")} style={{ height: 40 }} />
        </View>
      )}

      <Text style={styles.group}>NOTIFICATIONS</Text>
      <View style={styles.card}>
        <Row
          icon="notifications-outline"
          title="Go-live alerts"
          subtitle={
            !loggedIn ? "Log in to get alerts from channels you follow."
              : !alertsEnabled ? "Off"
                : alertConnected ? "On · connected" : "On · connecting..."
          }
          right={
            <Switch
              value={alertsEnabled}
              onValueChange={toggleAlerts}
              disabled={busy}
              trackColor={{ true: colors.accent, false: colors.surface3 }}
              thumbColor="#fff"
            />
          }
        />
        <Row icon="flash-outline" title="Send a test alert" subtitle="Check that notifications show on this phone" onPress={testAlert} />
      </View>
      <Text style={styles.note}>
        {"Alerts arrive while StreamX is open or running in the background. If your phone closes the app to save battery, you'll see who's live as soon as you open it again."}
      </Text>

      <Text style={styles.group}>CONNECTION</Text>
      <View style={styles.card}>
        <Row icon="server-outline" title="StreamX server" subtitle={serverUrl} onPress={() => router.push("/connect")}
          right={<Ionicons name="chevron-forward" size={18} color={colors.text3} />} />
      </View>

      {loggedIn && (
        <Button title="Log out" variant="danger" icon="log-out-outline" onPress={confirmLogout} style={{ marginTop: 24 }} />
      )}

      <Text style={styles.version}>StreamX Viewer {Constants.expoConfig?.version || ""}</Text>

    </ScrollView>
  );

}

const styles = StyleSheet.create({
  account: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  name: { color: colors.text, fontSize: 18, fontWeight: "800" },
  email: { color: colors.text2, fontSize: 13, marginTop: 2 },
  group: { color: colors.text3, fontSize: 12, fontWeight: "800", letterSpacing: 0.8, marginTop: 26, marginBottom: 8, marginLeft: 4 },
  card: { borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: "600" },
  rowSub: { color: colors.text2, fontSize: 13, marginTop: 2 },
  note: { color: colors.text3, fontSize: 12, lineHeight: 18, marginTop: 8, marginHorizontal: 4 },
  version: { color: colors.text3, fontSize: 12, textAlign: "center", marginTop: 30 },
});
