import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function NotFound() {
  return <main className="flex min-h-screen items-center justify-center px-4 py-6"><Card className="w-full max-w-md text-center"><CardHeader><CardTitle>APAR tidak ditemukan</CardTitle><CardDescription>ID APAR tidak valid atau aset tidak tersedia.</CardDescription></CardHeader><CardContent><Button asChild><Link href="/projects/apar-management">Kembali ke proyek APAR</Link></Button></CardContent></Card></main>
}
