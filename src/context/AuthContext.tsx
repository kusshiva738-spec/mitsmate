"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { FirebaseMessaging } from "@capacitor-firebase/messaging";
import { LocalNotifications } from "@capacitor/local-notifications";
declare global {
  interface Window {
    OneSignalDeferred: Array<(OneSignal: any) => void>;
  }
}

type AuthContextType = {
  user: any;
  profile: any;
  loading: boolean;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  logout: async () => {},
});

const isNative = () => Capacitor.isNativePlatform();
const isAndroid = () => Capacitor.getPlatform() === "android";

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("Timed out")), ms)
    ),
  ]);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const fcmTokenRef = useRef<string | null>(null);

  // ---------- AUTH SESSION ----------
  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!mounted) return;
        setUser(session?.user ?? null);
        setLoading(false);
      })
      .catch((e) => {
        console.log("AUTH ERROR:", e);
        if (mounted) setLoading(false);
      });

    // Keep this callback synchronous (no awaited supabase calls inside)
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // ---------- PROFILE ----------
  useEffect(() => {
    if (!user?.id) {
      setProfile(null);
      return;
    }
    let cancelled = false;

    supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) console.log("PROFILE ERROR:", error);
        setProfile(data ?? null);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // ---------- ONESIGNAL (WEB ONLY) ----------
  useEffect(() => {
    if (!user?.id || typeof window === "undefined" || isNative()) return;

    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal: any) => {
      try {
        await OneSignal.login(user.id);
      } catch (error) {
        console.error("ONESIGNAL LOGIN ERROR:", error);
      }
    });
  }, [user?.id]);

  // ---------- ANDROID FCM ----------
  useEffect(() => {
    const userId = user?.id;
    if (!userId || !isAndroid()) return;

    let active = true;
    const handles: PluginListenerHandle[] = [];

    const track = (h: PluginListenerHandle) => {
      if (active) handles.push(h);
      else h.remove(); // effect already cleaned up
    };

    async function saveToken(token: string) {
      fcmTokenRef.current = token;
      const { error } = await supabase.from("device_tokens").upsert(
        {
          user_id: userId,
          token,
          platform: "android",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "token" }
      );
      if (error) console.error("FCM TOKEN SAVE ERROR:", error);
    }

    async function setupFCM() {
      try {
        if (Capacitor.getPlatform() === "android") {
  await LocalNotifications.createChannel({
    id: "chai-notifications",
    name: "Chai Connect Notifications",
    description: "New Chai Connect invitations",
    importance: 5,
    sound: "default",
    vibration: true,
  });
}
        // Token refresh
        track(
          await FirebaseMessaging.addListener("tokenReceived", async (e) => {
            if (active && e.token) await saveToken(e.token);
          })
        );

        // Tap on a notification (app in background / closed)
        track(
          await FirebaseMessaging.addListener(
            "notificationActionPerformed",
            (event) => {
              const data = (event.notification?.data ?? {}) as Record<
                string,
                string
              >;
              if (data.type === "chess_invite" && data.inviteId) {
                router.push(`/chess/invite/${data.inviteId}`);
              } else if (
                (data.type === "chai_invite" || data.type === "chai_message") &&
                data.sessionId
              ) {
                router.push(`/chai/${data.sessionId}`);
              }
              //yha se
                else if (data.type === "chat_message" && data.chat_id) {
        router.push(`/chats/${data.chat_id}`);
      }
      //yha tak
            }
          )
        );

      track(
  await FirebaseMessaging.addListener(
    "notificationReceived",
    async (event) => {
      console.log("FOREGROUND NOTIFICATION:", event.notification);

      try {
        const notification = event.notification;

        // Android local notification permission
        let permission = await LocalNotifications.checkPermissions();

        if (permission.display !== "granted") {
          permission = await LocalNotifications.requestPermissions();
        }

        if (permission.display !== "granted") {
          console.log("LOCAL NOTIFICATION PERMISSION DENIED");
          return;
        }

        await LocalNotifications.schedule({
          notifications: [
            {
              id: Math.floor(Date.now() % 2147483647),
              title: notification.title || "MITS-Mate",
              body: notification.body || "You have a new notification",
              channelId: "chai-notifications",
              schedule: { at: new Date(Date.now() + 500) },
              extra: notification.data || {},
            },
          ],
        });

      } catch (error) {
        console.error("FOREGROUND LOCAL NOTIFICATION ERROR:", error);
      }
    }
  )
);

        // Permission
        let perm = await FirebaseMessaging.checkPermissions();
        if (perm.receive !== "granted") {
          perm = await FirebaseMessaging.requestPermissions();
          if (perm.receive !== "granted") {
            console.log("FCM PERMISSION DENIED");
            return;
          }
        }
        if (!active) return;

        // Token (timeout protects against emulators without Play Services)
        const { token } = await withTimeout(
          FirebaseMessaging.getToken(),
          15000
        );
        if (active && token) await saveToken(token);
      } catch (error) {
        // Never let FCM problems crash or block the app
        console.error("FCM REGISTRATION ERROR:", error);
      }
    }

    setupFCM();

    return () => {
      active = false;
      handles.forEach((h) => h.remove());
    };
  }, [user?.id, router]);

  // ---------- LOGOUT ----------
  async function logout() {
    try {
      if (isAndroid() && user?.id) {
        try {
          const token =
            fcmTokenRef.current ??
            (await withTimeout(FirebaseMessaging.getToken(), 5000)).token;

          if (token) {
            const { error } = await supabase
              .from("device_tokens")
              .delete()
              .eq("user_id", user.id)
              .eq("token", token);
            if (error) console.error("FCM TOKEN DELETE ERROR:", error);
          }
          await FirebaseMessaging.deleteToken();
        } catch (error) {
          console.error("FCM CLEANUP ERROR:", error);
        }
        fcmTokenRef.current = null;
      }

      if (!isNative() && typeof window !== "undefined") {
        window.OneSignalDeferred = window.OneSignalDeferred || [];
        window.OneSignalDeferred.push(async (OneSignal: any) => {
          try {
            await OneSignal.logout();
          } catch {}
        });
      }

      await supabase.auth.signOut();
    } catch (error) {
      console.error("LOGOUT ERROR:", error);
    }
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}