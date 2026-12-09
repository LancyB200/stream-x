import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Button, ErrorBanner } from "../components/ui";
import { normalizeServerUrl, request } from "../lib/api";
import { useSession } from "../lib/session";
import { colors } from "../lib/theme";

// Addresses to offer. EXPO_PUBLIC_STREAMX_URL is set by "Start Mobile App.bat"
// to the exact StreamX server address on your PC.
function suggestedAddresses() {
  const list = [];
  if (process.env.EXPO_PUBLIC_STREAMX_URL) list.push(process.env.EXPO_PUBLIC_STREAMX_URL);
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  if (host && host !== "localhost" && host !== "127.0.0.1") list.push(`http://${host}:5050`);
  if (Platform.OS === "android") list.push("http://10.0.2.2:5050"); // Android emulator → PC
  return [...new Set(list)];
}

export default function Connect() {

  const router = useRouter();
  const { serverUrl, setServerUrl } = useSession();

  const [input, setInput] = useState(serverUrl || process.env.EXPO_PUBLIC_STREAMX_URL || "");
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState("");

  const connect = async (value = input) => {
    const url = normalizeServerUrl(value);
    if (!url) {
      setError("Enter the address shown in the StreamX window on your PC.");
      return;
    }
    setTesting(true);
    setError("");
    try {
      const health = await request(url, "/api/health", { timeoutMs: 6000 });
      if (health.status !== "ok") throw new Error("The server answered, but its database isn't ready. Check MySQL on your PC.");
      await setServerUrl(url);
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setTesting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

        <View style={styles.logo}>
          <Ionicons name="play" size={30} color="#fff" />
        </View>
        <Text style={styles.title}>Connect to StreamX</Text>
        <Text style={styles.text}>
          Start StreamX on your PC, then type the phone address shown in the StreamX window.
          Your phone and PC must be on the same Wi-Fi.
        </Text>

        <ErrorBanner message={error} />

        <Text style={styles.label}>Server address</Text>
        <TextInput
          style={styles.input}
          placeholder="http://192.168.1.10:5050"
          placeholderTextColor={colors.text3}
          value={input}
          onChangeText={setInput}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={() => connect()}
        />

        <Button title="Connect" icon="link" onPress={() => connect()} loading={testing} style={{ marginTop: 14 }} />

        <Text style={[styles.label, { marginTop: 26 }]}>Suggestions</Text>
        {suggestedAddresses().map((addr) => (
          <Pressable key={addr} style={styles.suggestion} onPress={() => { setInput(addr); connect(addr); }}>
            <Ionicons name="desktop-outline" size={18} color={colors.text2} />
            <Text style={styles.suggestionText}>{addr}</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.text3} />
          </Pressable>
        ))}

      </ScrollView>
    </KeyboardAvoidingView>
  );

}

const styles = StyleSheet.create({
  content: { padding: 22, paddingTop: 30 },
  logo: {
    width: 60, height: 60, borderRadius: 18, backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center", marginBottom: 18,
  },
  title: { color: colors.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  text: { color: colors.text2, fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 22 },
  label: { color: colors.text, fontWeight: "700", marginBottom: 8 },
  input: {
    height: 50, borderRadius: 12, paddingHorizontal: 14, color: colors.text, fontSize: 16,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong,
  },
  suggestion: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: 8,
  },
  suggestionText: { flex: 1, color: colors.text, fontFamily: Platform.select({ android: "monospace", default: undefined }) },
});
