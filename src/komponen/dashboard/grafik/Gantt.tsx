/*
 * Gantt jadwal event (HTML, tanpa skrip klien) untuk rentang tiga bulan. Tiap baris adalah tautan ke rincian event yang
 * menuliskan nama, tanggal, dan status, lalu batang yang posisinya mengikuti tanggal mulai dan selesai (inklusif).
 * Warna batang menunjukkan status dan selalu didampingi teks status.
 */
import Link from "next/link";
import { LABEL_STATUS_EVENT, labelPeriode, labelTanggal } from "@/lib/format";
import { selisihHari, type EventGantt } from "@/lib/inti/grafik-owner";
import { TINTA, WARNA_STATUS_EVENT, bulanPendek } from "@/komponen/dashboard/grafik/gaya";

const URUT_STATUS = ["PENILAIAN", "DIAJUKAN", "SELESAI"] as const;

export default function Gantt({ dari, sampai, bulan, daftar, hariIni }: { dari: string; sampai: string; bulan: string[]; daftar: EventGantt[]; hariIni: string }) {
  const hari = selisihHari(dari, sampai) + 1;
  const posisi = (t: string) => (Math.min(Math.max(selisihHari(dari, t), 0), hari) / hari) * 100;
  const awalBulan = bulan.map((p) => ({ p, kiri: posisi(`${p}-01`) }));
  const adaHariIni = hariIni >= dari && hariIni <= sampai;
  const garisHariIni = posisi(hariIni) + 50 / hari;

  const skala = (
    <div className="relative h-full" aria-hidden>
      {awalBulan.map((b) => (
        <span key={b.p} className="absolute inset-y-0 border-l" style={{ left: `${b.kiri}%`, borderColor: TINTA.grid }} />
      ))}
      {adaHariIni && <span className="absolute inset-y-0 border-l-2 border-aksen/70" style={{ left: `${garisHariIni}%` }} />}
    </div>
  );

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Keterangan status">
        {URUT_STATUS.map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sm" style={{ background: WARNA_STATUS_EVENT[s] }} aria-hidden />
            {LABEL_STATUS_EVENT[s]}
          </li>
        ))}
        {adaHariIni && (
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3 border-l-2 border-aksen/70" aria-hidden />
            Hari ini
          </li>
        )}
      </ul>
      {/* Kepala bulan */}
      <div className="relative h-5 text-[11px] text-slate-500" aria-hidden>
        {awalBulan.map((b, i) => (
          <span key={b.p} className="absolute top-0 truncate pl-1" style={{ left: `${b.kiri}%`, width: `${(awalBulan[i + 1]?.kiri ?? 100) - b.kiri}%` }}>
            <span className="hidden sm:inline">{labelPeriode(b.p)}</span>
            <span className="sm:hidden">{bulanPendek(b.p)}</span>
          </span>
        ))}
      </div>
      <div className="relative">
      <div className="pointer-events-none absolute inset-0">{skala}</div>
      <ul className="relative" aria-label={`Event ${labelPeriode(bulan[0])} sampai ${labelPeriode(bulan[bulan.length - 1])}`}>
        {daftar.map((e) => {
          const kiri = posisi(e.mulai);
          const kanan = posisi(e.selesai) + 100 / hari;
          const tanggal = e.mulai === e.selesai ? labelTanggal(e.mulai) : `${labelTanggal(e.mulai)} sampai ${labelTanggal(e.selesai)}`;
          return (
            <li key={e.kode} className="relative">
              <Link
                href={`/fee-event/event?lihat=${e.kode}`}
                className="group block rounded-md py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-aksen/60"
                aria-label={`${e.nama}, ${e.kode}, ${tanggal}, status ${LABEL_STATUS_EVENT[e.status as keyof typeof LABEL_STATUS_EVENT] ?? e.status}`}
              >
                <span className="relative flex w-fit max-w-full flex-wrap items-baseline gap-x-2 rounded bg-white px-1 text-[13px]">
                  <span className="font-medium text-slate-800 group-hover:text-aksen-gelap group-hover:underline">{e.nama}</span>
                  <span className="text-[11px] text-slate-500">
                    {tanggal} · {LABEL_STATUS_EVENT[e.status as keyof typeof LABEL_STATUS_EVENT] ?? e.status}
                  </span>
                </span>
                <span className="relative mt-1 block h-2.5 overflow-hidden" aria-hidden>
                  <span
                    className="absolute inset-y-0 rounded"
                    style={{ left: `${kiri}%`, width: `max(${kanan - kiri}%, 6px)`, background: WARNA_STATUS_EVENT[e.status] ?? TINTA.teks }}
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      </div>
    </div>
  );
}
