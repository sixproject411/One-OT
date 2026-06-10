import type { Metadata } from "next"
import Script from "next/script"
import { Geist_Mono } from "next/font/google"
import NextTopLoader from "nextjs-toploader"
import "./globals.css"

import { ConnectionStatusProvider } from "@/components/providers/connection-status-provider"
import { Toaster } from "@/components/ui/sonner"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthProvider } from "@/lib/firebase/auth-context"

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

const fontSizeInitScript = `
  try {
    const storedValue = window.localStorage.getItem("ot-upa-font-size")
    if (!storedValue) {
      document.documentElement.style.setProperty("--font-size-scale", "87.5%")
    } else {
      const parsedValue = JSON.parse(storedValue)
      if (typeof parsedValue === "string") {
        document.documentElement.style.setProperty("--font-size-scale", parsedValue)
      }
    }
  } catch {
    document.documentElement.style.setProperty("--font-size-scale", "87.5%")
  }
`

export const metadata: Metadata = {
  title: "OT-UPA Insight",
  description: "Authentication with Firebase",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script id="font-size-init" strategy="beforeInteractive">
          {fontSizeInitScript}
        </Script>
        {process.env.NODE_ENV === "development" && (
          <Script
            src="//unpkg.com/react-grab/dist/index.global.js"
            crossOrigin="anonymous"
            strategy="beforeInteractive"
          />
        )}
      </head>
      <body className={`${geistMono.variable} antialiased`}>
        <NextTopLoader
          color="var(--primary)"
          crawlSpeed={150}
          easing="ease"
          height={3}
          initialPosition={0.12}
          shadow="0 0 12px var(--primary), 0 0 6px var(--primary)"
          showSpinner={false}
          speed={250}
          zIndex={60}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          storageKey="ot-upa-theme"
          disableTransitionOnChange
        >
          <ConnectionStatusProvider>
            <AuthProvider>{children}</AuthProvider>
          </ConnectionStatusProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
