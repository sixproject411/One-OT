"use client"

import Link from "next/link"
import { useEffect } from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"

import { captureException } from "@/lib/monitoring"

export default function GlobalError({
  error,
  reset,
  unstable_retry: unstableRetry,
}: {
  error: Error & { digest?: string }
  reset: () => void
  unstable_retry?: () => void
}) {
  useEffect(() => {
    console.error(error)
    captureException(error)
  }, [error])

  const retry = unstableRetry ?? reset

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: "#f8fafc",
          color: "#0f172a",
          fontFamily:
            '"Geist Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "720px",
            border: "1px solid rgba(15, 23, 42, 0.08)",
            borderRadius: "18px",
            backgroundColor: "#ffffff",
            boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)",
            padding: "32px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              height: "56px",
              width: "56px",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "18px",
              backgroundColor: "rgba(239, 68, 68, 0.12)",
              color: "#dc2626",
              marginBottom: "16px",
            }}
          >
            <AlertTriangle size={24} />
          </div>
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.35em",
              textTransform: "uppercase",
              color: "#64748b",
            }}
          >
            Critical Error
          </p>
          <h1 style={{ margin: "16px 0 12px", fontSize: "30px", lineHeight: 1.2 }}>
            The application shell failed
          </h1>
          <p style={{ margin: 0, color: "#475569", lineHeight: 1.7 }}>
            A critical application error occurred while rendering OT-UPA Insight. Retry the
            request or return to the projects hub.
          </p>
          {error.digest ? (
            <p style={{ margin: "16px 0 0", fontSize: "12px", color: "#64748b" }}>
              Reference: {error.digest}
            </p>
          ) : null}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              justifyContent: "center",
              marginTop: "24px",
            }}
          >
            <button
              onClick={retry}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                border: 0,
                borderRadius: "12px",
                backgroundColor: "#ea580c",
                color: "#ffffff",
                padding: "12px 18px",
                font: "inherit",
                cursor: "pointer",
              }}
            >
              <RefreshCw size={16} />
              Try Again
            </button>
            <Link
              href="/projects"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "12px",
                border: "1px solid rgba(15, 23, 42, 0.12)",
                color: "#0f172a",
                padding: "12px 18px",
                textDecoration: "none",
              }}
            >
              Back to Projects
            </Link>
          </div>
        </main>
      </body>
    </html>
  )
}
