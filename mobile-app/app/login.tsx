import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api-client";
import { colors, radii, spacing, typography } from "@/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function OwnerLoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSignIn() {
    if (submitting) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorMessage("Enter a valid Owner Admin email address.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("Enter your password (at least 8 characters).");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await login(normalizedEmail, password);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to sign in right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Brand Header */}
          <View style={styles.brandHeader}>
            <View style={styles.logoCircle}>
              <Image
                source={require("../assets/icon.png")}
                style={styles.logoImage}
                resizeMode="contain"
                accessibilityLabel="House of Munch logo"
              />
            </View>
            <Text style={styles.brandTitle}>House of Munch</Text>
            <View style={styles.badge}>
              <Ionicons name="shield-checkmark" size={14} color={colors.textOnYellow} />
              <Text style={styles.badgeText}>Owner Admin Portal</Text>
            </View>
            <Text style={styles.brandSubtitle}>
              Exclusive access for the restaurant owner to monitor live kitchen orders.
            </Text>
          </View>

          {/* White Login Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Owner Sign In</Text>
            <Text style={styles.cardSubtitle}>
              Use the same email and password as the House of Munch web Admin Panel.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>Email Address</Text>
              <View style={styles.inputRow}>
                <Ionicons name="mail-outline" size={18} color={colors.brandRed} />
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="owner@houseofmunch.in"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  editable={!submitting}
                  returnKeyType="next"
                  accessibilityLabel="Owner email address"
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputRow}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.brandRed} />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="current-password"
                  editable={!submitting}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSignIn()}
                  accessibilityLabel="Owner password"
                />
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>

            {errorMessage ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Ionicons name="alert-circle" size={18} color={colors.error} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            <Pressable
              style={({ pressed }) => [
                styles.submitButton,
                submitting && styles.submitDisabled,
                pressed && !submitting && styles.submitPressed,
              ]}
              onPress={() => void handleSignIn()}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel="Sign In"
            >
              {submitting ? (
                <ActivityIndicator size="small" color={colors.textOnBrand} />
              ) : (
                <>
                  <Text style={styles.submitText}>Sign In</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.textOnBrand} />
                </>
              )}
            </Pressable>

            <View style={styles.securityNote}>
              <Ionicons name="key-outline" size={15} color={colors.textSecondary} />
              <Text style={styles.securityNoteText}>
                Session tokens are encrypted in Android SecureStore. No Manager, Staff, or Customer
                accounts are permitted.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.brandRed,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.xl,
  },
  brandHeader: {
    alignItems: "center",
    gap: spacing.sm,
  },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.sm,
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  logoImage: {
    width: "86%",
    height: "86%",
  },
  brandTitle: {
    ...typography.display,
    color: colors.textOnBrand,
    textAlign: "center",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandYellow,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  badgeText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  brandSubtitle: {
    ...typography.bodySm,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    maxWidth: 300,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.lg,
    elevation: 6,
    shadowColor: "#2D0806",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  cardTitle: {
    ...typography.titleLg,
    color: colors.textPrimary,
  },
  cardSubtitle: {
    ...typography.bodySm,
    color: colors.textSecondary,
    marginTop: -spacing.sm,
  },
  field: {
    gap: spacing.xs,
  },
  label: {
    ...typography.label,
    color: colors.textPrimary,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: spacing.sm,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.errorSoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.bodySm,
    color: colors.error,
    flex: 1,
  },
  submitButton: {
    minHeight: 50,
    borderRadius: radii.pill,
    backgroundColor: colors.brandRed,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  submitDisabled: {
    opacity: 0.65,
  },
  submitPressed: {
    backgroundColor: colors.brandRedDark,
  },
  submitText: {
    ...typography.titleSm,
    color: colors.textOnBrand,
  },
  securityNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    backgroundColor: colors.brandYellowSoft,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "#F2D980",
  },
  securityNoteText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 16,
  },
});
