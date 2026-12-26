import { Redirect } from "expo-router";
import { LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";

export default function Index() {
  const { status } = useAuth();

  if (status === "restoring" || status === "offline") {
    return <LoadingState message="Verifying owner session..." />;
  }
  if (status === "authenticated") {
    return <Redirect href="/(tabs)/dashboard" />;
  }
  return <Redirect href="/login" />;
}
