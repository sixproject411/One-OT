import { Bytes } from "firebase/firestore"

import pako from "pako"

interface StoredAoaPayload {
  aoa?: unknown
  _compressed?: unknown
}

function compressAoaForFirestore(aoa: (string | number | null)[][]) {
  const json = JSON.stringify(aoa)
  const compressed = pako.gzip(json)

  return {
    aoa: Bytes.fromUint8Array(compressed),
    _compressed: true as const,
  }
}

function parseAoaFromFirestore(payload: StoredAoaPayload): unknown[][] {
  try {
    if (payload._compressed === true) {
      if (!(payload.aoa instanceof Bytes)) return []
      const json = pako.ungzip(payload.aoa.toUint8Array(), { to: "string" })
      const parsed: unknown = JSON.parse(json)
      return Array.isArray(parsed) ? parsed : []
    }

    const parsed: unknown = typeof payload.aoa === "string" ? JSON.parse(payload.aoa) : payload.aoa
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export { compressAoaForFirestore, parseAoaFromFirestore }
