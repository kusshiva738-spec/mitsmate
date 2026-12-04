
import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

import { AuthProvider } from "@/context/AuthContext";

export const metadata: Metadata = {
  title: "MITS Mate",
  description: "Campus Connection Platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <Script
          id="onesignal-queue"
          strategy="beforeInteractive"
        >
          {`
            window.OneSignalDeferred = window.OneSignalDeferred || [];
          `}
        </Script>
      </head>

      <body>
        <Script
          src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
          strategy="afterInteractive"
        />

        <Script
          id="onesignal-init"
          strategy="afterInteractive"
        >
          {`
            window.OneSignalDeferred = window.OneSignalDeferred || [];

            window.OneSignalDeferred.push(async function(OneSignal) {
              await OneSignal.init({
                appId: "5de8e273-9ad6-497a-a099-b5f218c5bbb5",

                allowLocalhostAsSecureOrigin: true,

                promptOptions: {
                  slidedown: {
                    prompts: [
                      {
                        type: "push",
                        autoPrompt: true,
                        delay: {
                          pageViews: 1,
                          timeDelay: 10
                        }
                      }
                    ]
                  }
                }
              });
            });
          `}
        </Script>

        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
