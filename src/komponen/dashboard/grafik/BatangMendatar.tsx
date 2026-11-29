/*
 * Batang horizontal HTML (tanpa skrip klien): tiap baris adalah tautan berisi nama, nilai tertulis, dan batang yang
 * panjangnya sebanding dengan nilai terbesar. Segmen bertumpuk dipisah celah 2 px. Nilai selalu tertulis, jadi tidak ada
 * angka yang hanya bisa dibaca lewat tooltip.
 */
import Link from "next/link";

export type SegmenBatang = { nama: string; nilai: number; warna: string };
export type BarisBatang = { kunci: string; label: string; sublabel?: string; href: string; teksNilai: string; rincian?: string; segmen: SegmenBatang[] };

export default function BatangMendatar({ baris, label }: { baris: BarisBatang[]; label: string }) {
  const maks = Math.max(1, ...baris.map((b) => b.segmen.reduce((s, x) => s + Math.max(x.nilai, 0), 0)));
  return (
    <ul className="space-y-1" aria-label={label}>
      {baris.map((b) => {
        const segmen = b.segmen.filter((s) => s.nilai > 0);
        return (
          <li key={b.kunci}>
            <Link
              href={b.href}
              className="group block rounded-md px-2 py-1.5 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-aksen/60"
              aria-label={`${b.label}${b.sublabel ? ` (${b.sublabel})` : ""}: ${b.teksNilai}${b.rincian ? `, ${b.rincian}` : ""}`}
            >
              <span className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="min-w-0 text-slate-700 group-hover:text-aksen-gelap">
                  {b.label}
                  {b.sublabel && <span className="ml-1.5 text-[11px] whitespace-nowrap text-slate-500">{b.sublabel}</span>}
                </span>
                <span className="shrink-0 font-semibold text-slate-900 tabular-nums">{b.teksNilai}</span>
              </span>
              <span className="mt-1 flex h-2.5 gap-0.5" style={{ width: `${(segmen.reduce((t, x) => t + x.nilai, 0) / maks) * 100}%` }} aria-hidden>
                {segmen.map((s, i) => (
                  <span
                    key={s.nama}
                    title={s.nama}
                    className={`block h-full ${i === segmen.length - 1 ? "rounded-r" : ""}`}
                    style={{ flex: `${s.nilai} 1 0px`, minWidth: 3, background: s.warna }}
                  />
                ))}
              </span>
              {b.rincian && <span className="mt-0.5 block text-[11px] text-slate-500">{b.rincian}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
