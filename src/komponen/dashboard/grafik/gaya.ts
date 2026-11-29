/*
 * Warna dan format bersama grafik dashboard Owner (aman untuk klien).
 * Palet kategori diuji dengan validator palet skill dataviz (mode terang, permukaan putih): lolos rentang terang,
 * batas kroma, beda warna buta warna antar tetangga (terendah 11,0) dan beda warna normal (terendah 20,5). Warna 2, 4,
 * dan 5 di bawah kontras 3:1, jadi setiap grafik wajib punya label langsung atau tabel. Warna 1 adalah teal aksen
 * aplikasi yang dinaikkan kromanya (#0b7a77 terlalu kelabu untuk warna seri).
 */
import { NAMA_BULAN } from "@/lib/inti/tanggal";

export const WARNA_SERI = ["#0d9488", "#f47230", "#257de0", "#f2a600", "#ee7fac", "#6a4ce2"] as const;
/** Potongan "Lainnya" di donat: abu netral, bukan warna seri ketujuh. */
export const WARNA_LAINNYA = "#94a3b8";
/** Status event (Gantt): status bawaan dataviz untuk selesai dan menunggu, biru seri untuk yang masih dinilai. */
export const WARNA_STATUS_EVENT: Record<string, string> = { PENILAIAN: "#257de0", DIAJUKAN: "#fbb315", SELESAI: "#0aac23" };

/** Garis bantu, sumbu, dan tinta teks (token slate yang dipakai aplikasi). */
export const TINTA = { grid: "#e2e8f0", sumbu: "#cbd5e1", teks: "#64748b", utama: "#0f172a", sorot: "#f1f5f9" } as const;

const angkaPendek = (n: number, digit: number) => n.toLocaleString("id-ID", { maximumFractionDigits: digit });

/** Rupiah ringkas untuk sumbu dan label: 104419861 -> "Rp104,4 jt", 1993500000 -> "Rp1,99 M". */
export function rupiahRingkas(n: number): string {
  const tanda = n < 0 ? "−" : "";
  const a = Math.abs(n);
  if (a >= 1e9) return `${tanda}Rp${angkaPendek(a / 1e9, 2)} M`;
  if (a >= 1e6) return `${tanda}Rp${angkaPendek(a / 1e6, a >= 1e8 ? 0 : 1)} jt`;
  if (a >= 1e3) return `${tanda}Rp${angkaPendek(a / 1e3, 0)} rb`;
  return `${tanda}Rp${angkaPendek(a, 0)}`;
}

/** "2026-11" -> "Nov 26". */
export const bulanPendek = (periode: string) => `${NAMA_BULAN[+periode.slice(5, 7) - 1].slice(0, 3)} ${periode.slice(2, 4)}`;

/** Batas atas sumbu yang rapi (1, 2, 2,5, 5 x 10^n) dan langkah garis bantunya. */
export function skalaRapi(maks: number, jumlahGaris = 4): { atas: number; langkah: number } {
  if (maks <= 0) return { atas: 1, langkah: 1 };
  const kasar = maks / jumlahGaris;
  const pangkat = 10 ** Math.floor(Math.log10(kasar));
  const langkah = ([1, 2, 2.5, 5, 10].find((k) => k * pangkat >= kasar) ?? 10) * pangkat;
  return { atas: Math.ceil(maks / langkah) * langkah, langkah };
}

/** Persen satu desimal gaya Indonesia: 0.4567 -> "45,7%". */
export const persen = (bagian: number, total: number) => `${angkaPendek(total ? (bagian / total) * 100 : 0, 1)}%`;
