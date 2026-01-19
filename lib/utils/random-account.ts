import { POSITIONS, type Position } from "@/lib/types/user"
import type { RegisterFormData } from "@/lib/utils/validators"

const SAMPLE_NAMES = [
  "Budi Santoso",
  "Siti Nurhaliza",
  "Ahmad Fauzi",
  "Dewi Lestari",
  "Rizki Ramadhan",
  "Maya Sari",
  "Andi Wijaya",
  "Fitri Handayani",
  "Dimas Prasetyo",
  "Ratna Wulandari",
  "Iwan Dwi Purwanto",
  "Linda Kartini",
  "Hendra Gunawan",
  "Putri Ayu",
  "Fajar Nugroho",
]

function randomNumber(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function randomChoice<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

export function generateRandomAccountData(): RegisterFormData {
  const userNumber = randomNumber(1, 999).toString().padStart(3, "0")

  return {
    fullName: randomChoice(SAMPLE_NAMES),
    idNumber: `EMP${randomNumber(10000, 99999)}`,
    phoneNumber: `08${randomNumber(1000000000, 9999999999)}`,
    position: randomChoice(POSITIONS) as Position,
    email: `user${userNumber}@test.com`,
    password: "admin123",
  }
}
