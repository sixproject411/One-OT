import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore"

import { APAR_AREAS, APAR_DEFAULT_INTERVAL_DAYS } from "@/features/apar-management/model/constants"
import type { AparActor, AparAreaConfig } from "@/features/apar-management/model/types"
import { db } from "@/lib/firebase/config"

function areaConfigRef(projectId: string, area: string) {
  return doc(db, "projects", projectId, "area-configs", area)
}

export function subscribeAparAreaConfigs(
  projectId: string,
  onData: (configs: AparAreaConfig[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "projects", projectId, "area-configs"), orderBy("area"), limit(300)),
    (snapshot) => onData(snapshot.docs.map((config) => config.data() as AparAreaConfig)),
    onError
  )
}

export async function ensureDefaultAparAreaConfigs(
  projectId: string,
  _actor: AparActor
): Promise<void> {
  await Promise.all(
    APAR_AREAS.map(async (area) => {
      const ref = areaConfigRef(projectId, area)
      await runTransaction(db, async (transaction) => {
        if ((await transaction.get(ref)).exists()) return
        transaction.set(ref, {
          area,
          intervalDays: APAR_DEFAULT_INTERVAL_DAYS,
          effectiveFrom: Timestamp.now(),
          active: true,
          notes: "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      })
    })
  )
}
