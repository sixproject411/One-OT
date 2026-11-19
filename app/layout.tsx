import type { Metadata, Viewport } from "next"
import Script from "next/script"
import { Geist_Mono } from "next/font/google"
import NextTopLoader from "nextjs-toploader"
import "./globals.css"

import { ConnectionStatusProvider } from "@/components/providers/connection-status-provider"
import { Toaster } from "@/components/ui/sonner"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthProvider } from "@/lib/firebase/auth-context"
import { ReactGrab } from "@/components/dev/react-grab"
import { PwaRegister } from "@/components/pwa/pwa-register"

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

const fontSizeInitScript = `
  try {
    const storedValue = window.localStorage.getItem("ot-upa-font-size")
    if (!storedValue) {
      document.documentElement.style.setProperty("--font-size-scale", "81.25%")
    } else {
      const parsedValue = JSON.parse(storedValue)
      if (typeof parsedValue === "string") {
        document.documentElement.style.setProperty("--font-size-scale", parsedValue)
      }
    }
  } catch {
    document.documentElement.style.setProperty("--font-size-scale", "81.25%")
  }
`

export const metadata: Metadata = {
<<<<<<< HEAD
  metadataBase: new URL("https://ot-upa-insight.vercel.app"),
=======
  metadataBase: new URL("https://upapdn.homes"),
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  title: {
    default: "OT-UPA Insight",
    template: "%s | OT-UPA Insight",
  },
  description:
    "Portal pemantauan IoT dan manajemen produksi PT Ultra Prima Abadi (OT Group) Pandaan.",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "OT-UPA Insight",
    title: "OT-UPA Insight",
    description:
      "Portal pemantauan IoT dan manajemen produksi PT Ultra Prima Abadi (OT Group) Pandaan.",
    url: "/",
  },
  twitter: {
    card: "summary",
  },
}

export const viewport: Viewport = {
  themeColor: [
    {
      media: "(prefers-color-scheme: light)",
      color: "#17335A",
    },
    {
      media: "(prefers-color-scheme: dark)",
      color: "oklch(0.1797 0.0043 308.1928)",
    },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <Script id="font-size-init" strategy="beforeInteractive">
          {fontSizeInitScript}
        </Script>
      </head>
      <body className={`${geistMono.variable} antialiased`}>
        {process.env.NODE_ENV === "development" && <ReactGrab />}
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
            <PwaRegister />
            <AuthProvider>{children}</AuthProvider>
          </ConnectionStatusProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
