import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { LoginPanel } from "@/components/LoginPanel";

export default async function LoginPage() {
  const user = await getCurrentUser();
  const isLocalPreview = !isSupabaseConfigured();

  return <LoginPanel currentUser={user} isLocalPreview={isLocalPreview} />;
}
