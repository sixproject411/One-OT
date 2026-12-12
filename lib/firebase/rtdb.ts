import { getDatabase } from "firebase/database"

import { app, DEFAULT_FIREBASE_DATABASE_URL } from "@/lib/firebase/config"

const databaseUrl =
  process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.trim() ||
  DEFAULT_FIREBASE_DATABASE_URL

export const rtdb = getDatabase(app, databaseUrl)
