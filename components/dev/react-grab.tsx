"use client"

import { useEffect } from "react"

export function ReactGrab() {
  useEffect(() => {
    void import("react-grab")
  }, [])

  return null
}
