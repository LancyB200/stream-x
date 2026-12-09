import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { Button, ErrorBanner } from "../components/ui";
import { useSession } from "../lib/session";
import { colors } from "../lib/theme";
import { formStyles as styles } from "../components/formStyles";

export default function Login() {

  const router = useRouter();
  const { api, signIn } = useSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await api("/api/login", { method: "POST", body: { email: email.trim(), password }, auth: false });
      await signIn(data.token, data.user);
      router.back();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.text}>Log in to follow channels, chat and get go-live alerts.</Text>

        <ErrorBanner message={error} />

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          placeholder="you@example.com"
          placeholderTextColor={colors.text3}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />

        <Text style={[styles.label, { marginTop: 16 }]}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Your password"
          placeholderTextColor={colors.text3}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />

        <Button title="Log in" onPress={submit} loading={loading} style={{ marginTop: 22 }} />
        <Button title="Create an account" variant="secondary" onPress={() => router.replace("/register")} style={{ marginTop: 10 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );

}
