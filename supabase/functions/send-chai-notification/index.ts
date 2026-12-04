import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
};

type WebhookPayload = {
  type?: string;
  table?: string;
  schema?: string;
  record?: Record<string, unknown>;
};

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function encodeJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

async function getFirebaseAccessToken(serviceAccount: {
  client_email: string;
  private_key: string;
  token_uri?: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeJson({ alg: "RS256", typ: "JWT" });
  const claims = encodeJson({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: serviceAccount.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  });
  const unsigned = `${header}.${claims}`;
  const pem = serviceAccount.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (char) => char.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)),
  );
  const assertion = `${unsigned}.${base64Url(signature)}`;
  const response = await fetch(serviceAccount.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok || typeof result.access_token !== "string") {
    throw new Error("Firebase OAuth token exchange failed");
  }
  return result.access_token;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  const webhookSecret = Deno.env.get("CHAI_NOTIFICATION_WEBHOOK_SECRET");
  if (!webhookSecret || request.headers.get("x-webhook-secret") !== webhookSecret) {
    return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  }

  try {
    const payload = await request.json() as WebhookPayload;
    const record = payload.record;
    if (!record || payload.schema !== "public") {
      return new Response("Ignored", { status: 202, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const accountJson = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
    if (!supabaseUrl || !serviceRoleKey || !accountJson) {
      throw new Error("Required server environment is not configured");
    }
    const account = JSON.parse(accountJson) as {
      project_id: string;
      client_email: string;
      private_key: string;
      token_uri?: string;
    };
    if (!account.project_id || !account.client_email || !account.private_key) {
      throw new Error("Firebase service account configuration is invalid");
    }

    const db = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let recipientIds: string[] = [];
    let title = "Chai Connect";
    let body = "You have a new Chai Connect update.";
    let data: Record<string, string> = { type: "chai" };

    if (payload.table === "chai_sessions" && payload.type === "INSERT") {
      const senderId = String(record.user1_id || "");
      const recipientId = String(record.user2_id || "");
      if (!senderId || !recipientId || record.status !== "pending") {
        return new Response("Ignored", { status: 202, headers: corsHeaders });
      }
      recipientIds = [recipientId];
      title = "New Chai invitation";
      body = "Someone invited you to connect over chai.";
      data = { type: "chai_invite", sessionId: String(record.id || "") };
    } else if (payload.table === "chai_messages" && payload.type === "INSERT") {
      const sessionId = String(record.session_id || "");
      const senderId = String(record.sender_id || "");
      if (!sessionId || !senderId) {
        return new Response("Ignored", { status: 202, headers: corsHeaders });
      }
      const { data: session, error } = await db
        .from("chai_sessions")
        .select("user1_id,user2_id,status")
        .eq("id", sessionId)
        .maybeSingle();
      if (error) throw new Error("Could not resolve Chai session");
      if (!session || session.status !== "accepted") {
        return new Response("Ignored", { status: 202, headers: corsHeaders });
      }
      recipientIds = [session.user1_id === senderId ? session.user2_id : session.user1_id];
      if (session.user1_id !== senderId && session.user2_id !== senderId) {
        return new Response("Ignored", { status: 202, headers: corsHeaders });
      }
      title = "New Chai message";
      body = "Your Chai buddy sent you a message.";
      data = { type: "chai_message", sessionId };
    } else {
      return new Response("Ignored", { status: 202, headers: corsHeaders });
    }

    const { data: tokens, error: tokenError } = await db
      .from("device_tokens")
      .select("token")
      .in("user_id", recipientIds)
      .eq("platform", "android");
    if (tokenError) throw new Error("Could not load Android device tokens");
    if (!tokens?.length) {
      return new Response("No Android devices registered", { status: 202, headers: corsHeaders });
    }

    const accessToken = await getFirebaseAccessToken(account);
    const results = await Promise.all(tokens.map(async ({ token }) => {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title, body },
              data,
              android: { priority: "HIGH" },
            },
          }),
        },
      );
      if (response.status === 404 || response.status === 400) {
        const errorBody = await response.json().catch(() => ({}));
        if (errorBody?.error?.details?.some((item: { errorCode?: string }) =>
          item.errorCode === "UNREGISTERED"
        )) {
          await db.from("device_tokens").delete().eq("token", token);
          return false;
        }
      }
      return response.ok;
    }));

    return Response.json(
      { sent: results.filter(Boolean).length, failed: results.filter((sent) => !sent).length },
      { headers: corsHeaders },
    );
  } catch (error) {
    console.error("Chai notification delivery failed:", error instanceof Error ? error.message : "Unknown error");
    return new Response("Notification delivery failed", { status: 500, headers: corsHeaders });
  }
});
