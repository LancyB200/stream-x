import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { Button, ErrorBanner } from "../components/ui";
import { useSession } from "../lib/session";
import { colors } from "../lib/theme";
import { formStyles as styles } from "../components/formStyles";

export default function Register() {

  const router = useRouter();
  const { api, signIn } = useSession();

  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    if (!/^[A-Za-z0-9_]{3,30}$/.test(form.username)) {
      setError("Username must be 3–30 characters: letters, numbers or underscores.");
      return;
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await api("/api/register", { method: "POST", body: { ...form, email: form.email.trim() }, auth: false });
      const data = await api("/api/login", { method: "POST", body: { email: form.email.trim(), password: form.password }, auth: false });
      await signIn(data.token, data.user);
      router.back();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const field = (key, label, props) => (
    <>
      <Text style={[styles.label, { marginTop: 16 }]}>{label}</Text>
      <TextInput
        style={styles.input}
        placeholderTextColor={colors.text3}
        value={form[key]}
        onChangeText={set(key)}
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
      />
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.text}>Free, and you can watch, chat and follow right away.</Text>

        <ErrorBanner message={error} />

        {field("username", "Username", { placeholder: "your_name", maxLength: 30 })}
        {field("email", "Email", { placeholder: "you@example.com", keyboardType: "email-address", autoComplete: "email" })}
        {field("password", "Password", { placeholder: "At least 6 characters", secureTextEntry: true, autoComplete: "password-new" })}

        <Button title="Create account" onPress={submit} loading={loading} style={{ marginTop: 22 }} />
        <Button title="I already have an account" variant="secondary" onPress={() => router.replace("/login")} style={{ marginTop: 10 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );

}
