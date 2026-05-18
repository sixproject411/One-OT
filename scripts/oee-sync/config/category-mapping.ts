export interface CategoryMapping {
  keywords: string[]
  level0: "UnPlanned Downtime" | "Planned Downtime"
  level1: string
  level2: string
  level3: string
  masukOee: boolean
}

export const CATEGORY_MAPPINGS: CategoryMapping[] = [
  {
    keywords: ["bahan baku", "tunggu bahan", "waiting material", "raw material"],
    level0: "UnPlanned Downtime",
    level1: "Waiting",
    level2: "Material",
    level3: "PARAMDT4376",
    masukOee: true,
  },
  {
    keywords: ["bahan packing", "packaging material", "kemasan", "packaging"],
    level0: "UnPlanned Downtime",
    level1: "Waiting",
    level2: "Material",
    level3: "PARAMDT4375",
    masukOee: true,
  },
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
  {
    keywords: ["change over", "ganti produk", "ganti item", "co ", "ganti line"],
    level0: "UnPlanned Downtime",
    level1: "Change Over",
    level2: "",
    level3: "PARAMDT4366",
    masukOee: true,
  },
  {
    keywords: ["setup", "setting", "persiapan", "persiapan mesin", "setup mesin"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },
  {
    keywords: ["shutdown", "shut down", "mati planned", "shutdown planned"],
    level0: "Planned Downtime",
    level1: "Shutdown",
    level2: "General",
    level3: "PARAMDT4380",
    masukOee: true,
  },
  {
    keywords: ["proses", "process", "gagal proses", "masalah proses", "quality issue"],
    level0: "UnPlanned Downtime",
    level1: "Process Failure",
    level2: "",
    level3: "PARAMDT4363",
    masukOee: true,
  },
  {
    keywords: ["mesin", "machine", "breakdown", "rusak", "kerusakan", "malfungsi"],
    level0: "UnPlanned Downtime",
    level1: "Machine Breakdown",
    level2: "",
    level3: "PARAMDT4299",
    masukOee: false,
  },
  {
    keywords: ["cleaning", "bersih", "cuci", "sanitasi", "hygiene"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },
  {
    keywords: ["maintenance", "overhaul", "servis", "perawatan", "preventif"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },
  {
    keywords: ["trial", "testing", "uji coba", "sample"],
    level0: "Planned Downtime",
    level1: "Set Up",
    level2: "General",
    level3: "PARAMDT4378",
    masukOee: true,
  },
  {
    keywords: [],
    level0: "UnPlanned Downtime",
    level1: "Process Failure",
    level2: "",
    level3: "PARAMDT4363",
    masukOee: true,
  },
]
