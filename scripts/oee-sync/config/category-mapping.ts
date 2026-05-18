export interface CategoryMapping {
  keywords: string[]
  level0: "UnPlanned Downtime" | "Planned Downtime"
  level1: string
  level2: string
  level3: string
  masukOee: boolean
}

export const CATEGORY_MAPPINGS: CategoryMapping[] = [
  // === PLANNED DOWNTIME ===
  // Planned Downtime > Change Over > General > Ganti rasa (PARAMDT4379)
  {
    keywords: ["change over", "ganti produk", "ganti item", "ganti line"],
    level0: "Planned Downtime",
    level1: "Change Over",
    level2: "General",
    level3: "PARAMDT4379",
    masukOee: true,
  },
  // Planned Downtime > Set Up > General > Setting awal start (PARAMDT4378)
  {
    keywords: ["setup", "setting", "persiapan", "persiapan mesin", "setup mesin"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },
  // Planned Downtime > Shutdown > General > Stop lebih awal (PARAMDT4380)
  {
    keywords: ["shutdown", "shut down", "mati planned", "shutdown planned"],
    level0: "Planned Downtime",
    level1: "Shutdown",
    level2: "General",
    level3: "PARAMDT4380",
    masukOee: true,
  },
  // Planned Downtime > Set Up > General > Setting awal start (PARAMDT4378)
  {
    keywords: ["cleaning", "bersih", "cuci", "sanitasi", "hygiene"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },
  // Planned Downtime > Set Up > General > Setting awal start (PARAMDT4378)
  {
    keywords: ["maintenance", "overhaul", "servis", "perawatan", "preventif"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },
  // Planned Downtime > Set Up > General > Setting awal start (PARAMDT4378)
  {
    keywords: ["trial", "testing", "uji coba", "sample"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },

  // === UNPLANNED DOWNTIME ===
  // UnPlanned Downtime > Waiting > Material > Tunggu bahan Baku (PARAMDT4376)
  {
    keywords: ["bahan baku", "tunggu bahan", "waiting material", "raw material", "material downtime"],
    level0: "UnPlanned Downtime",
    level1: "Waiting",
    level2: "Material",
    level3: "PARAMDT4376",
    masukOee: true,
  },
  // UnPlanned Downtime > Waiting > Material > Tunggu bahan Packing (PARAMDT4375)
  {
    keywords: ["bahan packing", "packaging material", "kemasan", "packaging"],
    level0: "UnPlanned Downtime",
    level1: "Waiting",
    level2: "Material",
    level3: "PARAMDT4375",
    masukOee: true,
  },
  // UnPlanned Downtime > Facility/Infrastructur > Ruang packing > PARAMDT4371
  {
    keywords: ["rh ", "kelembaban", "humidity", "rh diatas"],
    level0: "UnPlanned Downtime",
    level1: "Facility/Infrastructur",
    level2: "Ruang packing",
    level3: "PARAMDT4371",
    masukOee: true,
  },
  {
    keywords: ["suhu ruang", "temperature", "suhu tidak", "ac ruangan", "pendingin"],
    level0: "UnPlanned Downtime",
    level1: "Facility/Infrastructur",
    level2: "Ruang packing",
    level3: "PARAMDT4371",
    masukOee: true,
  },
  // UnPlanned Downtime > Force Majeure > PLN > PARAMDT4374
  {
    keywords: ["pln", "listrik", "mati lampu", "pemadaman", "genset"],
    level0: "UnPlanned Downtime",
    level1: "Force Majeure",
    level2: "PLN",
    level3: "PARAMDT4374",
    masukOee: true,
  },
  {
    keywords: ["alam", "banjir", "gempa", "cuaca", "hujan", "badai"],
    level0: "UnPlanned Downtime",
    level1: "Force Majeure",
    level2: "Alam",
    level3: "PARAMDT4374",
    masukOee: true,
  },
  // UnPlanned Downtime > Process Failure > "" > PARAMDT4363 (Production Downtime)
  {
    keywords: ["proses", "process", "gagal proses", "masalah proses", "quality issue", "production downtime"],
    level0: "UnPlanned Downtime",
    level1: "Process Failure",
    level2: "",
    level3: "PARAMDT4363",
    masukOee: true,
  },
  // UnPlanned Downtime > Machine Breakdown > "" > PARAMDT4299 (Machine Downtime)
  {
    keywords: ["mesin", "machine", "breakdown", "rusak", "kerusakan", "malfungsi", "machine downtime"],
    level0: "UnPlanned Downtime",
    level1: "Machine Breakdown",
    level2: "",
    level3: "PARAMDT4299",
    masukOee: false,
  },
  // UnPlanned Downtime > Process Failure > "" > PARAMDT4363 (Other Downtime fallback)
  {
    keywords: ["other downtime", "lainnya", "lain-lain", "dll"],
    level0: "UnPlanned Downtime",
    level1: "Process Failure",
    level2: "",
    level3: "PARAMDT4363",
    masukOee: true,
  },
  // Fallback: no keywords matched → Process Failure
  {
    keywords: [],
    level0: "UnPlanned Downtime",
    level1: "Process Failure",
    level2: "",
    level3: "PARAMDT4363",
    masukOee: true,
  },
]
