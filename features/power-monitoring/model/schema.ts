import { z } from "zod"

import { POWER_CAPABILITIES, POWER_METER_FAMILIES } from "@/features/power-monitoring/model/constants"

export const powerDeviceConfigSchema = z.object({
  displayName: z.string().trim().min(1, "Nama perangkat wajib diisi").max(80),
  location: z.string().trim().max(120),
  meterFamily: z.enum(POWER_METER_FAMILIES),
  capabilities: z.array(z.enum(POWER_CAPABILITIES)).min(1, "Pilih minimal satu kapabilitas"),
  enabled: z.boolean(),
})

export type PowerDeviceConfigValues = z.infer<typeof powerDeviceConfigSchema>
