import { getDatabase } from "firebase/database"

import { app } from "@/lib/firebase/config"

export const rtdb = getDatabase(app)
