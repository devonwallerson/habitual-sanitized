import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthProvider } from "@/components/auth-provider"
import { ConfigProvider } from "@/components/config-provider"
import { loadServerConfig } from "@/lib/config/server"
import { UserSettingsProvider } from "@/components/user-settings-provider"
import { PWARegister } from "@/components/pwa-register"
import { AppSettingsProvider } from "@/components/app-settings-provider"
import { APP_BRAND } from "@/lib/brand"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: APP_BRAND.name,
  description: APP_BRAND.description,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: APP_BRAND.name,
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#000000",
  colorScheme: "dark",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const config = loadServerConfig()

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          forcedTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <ConfigProvider config={config}>
            <AuthProvider>
              <UserSettingsProvider>
                <AppSettingsProvider>
                  {children}
                  <PWARegister />
                </AppSettingsProvider>
              </UserSettingsProvider>
            </AuthProvider>
          </ConfigProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
