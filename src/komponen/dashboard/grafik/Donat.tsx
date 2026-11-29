"use client";

/*
 * Donat SVG dengan daftar keterangan yang selalu menampilkan nama, jumlah, dan persentase tiap potongan (nilai tidak
 * pernah hanya ada di tooltip). Menyorot atau memfokus potongan maupun baris keterangan menonjolkan pasangannya.
 */
import { useState } from "react";
import { rupiah } from "@/lib/format";
import { persen, rupiahRingkas } from "@/komponen/dashboard/grafik/gaya";

export type PotonganDonat = { kode: string; nama: string; jumlah: number; warna: string; rincian?: string };

const UKURAN = 176;
const TEBAL = 26;

function busur(cx: number, cy: number, r: number, a0: number, a1: number) {
  const titik = (a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = titik(a0);
  const [x1, y1] = titik(a1);
  return `M${x0},${y0}A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1},${y1}`;
}

export default function Donat({ label, potongan, labelTotal }: { label: string; potongan: PotonganDonat[]; labelTotal: string }) {
  const [aktif, setAktif] = useState<string | null>(null);
  const total = potongan.reduce((s, p) => s + p.jumlah, 0);
  const r = UKURAN / 2 - TEBAL / 2;
  const c = UKURAN / 2;
  // Celah 2 px warna permukaan di antara potongan, dinyatakan sebagai sudut di jari-jari tengah cincin.
  const celah = potongan.filter((p) => p.jumlah > 0).length > 1 ? 2 / r : 0;
  const sudut = (j: number) => (total ? (j / total) * Math.PI * 2 : 0);
  const busurPotongan = potongan.map((p, i) => {
    const mulai = sudut(potongan.slice(0, i).reduce((s, x) => s + x.jumlah, 0));
    return { ...p, a0: mulai + celah / 2, a1: mulai + sudut(p.jumlah) - celah / 2 };
  });
  const sorot = potongan.find((p) => p.kode === aktif);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <svg width={UKURAN} height={UKURAN} viewBox={`0 0 ${UKURAN} ${UKURAN}`} className="shrink-0" role="img" aria-label={`${label}: ${potongan.map((p) => `${p.nama} ${rupiah(p.jumlah)} (${persen(p.jumlah, total)})`).join(", ")}`}>
        <circle cx={c} cy={c} r={r} fill="none" stroke="#f1f5f9" strokeWidth={TEBAL} />
        {busurPotongan.map((p) =>
          total > 0 && p.jumlah === total ? (
            <circle key={p.kode} cx={c} cy={c} r={r} fill="none" stroke={p.warna} strokeWidth={TEBAL} opacity={aktif && aktif !== p.kode ? 0.35 : 1} />
          ) : p.a1 > p.a0 ? (
            <path
              key={p.kode}
              d={busur(c, c, r, p.a0, p.a1)}
              fill="none"
              stroke={p.warna}
              strokeWidth={aktif === p.kode ? TEBAL + 4 : TEBAL}
              opacity={aktif && aktif !== p.kode ? 0.35 : 1}
              onPointerEnter={() => setAktif(p.kode)}
              onPointerLeave={() => setAktif(null)}
            />
          ) : null,
        )}
        <text x={c} y={c - 4} textAnchor="middle" fontSize={15} fontWeight={700} fill="#0f172a">
          {rupiahRingkas(sorot ? sorot.jumlah : total)}
        </text>
        <text x={c} y={c + 14} textAnchor="middle" fontSize={11} fill="#64748b">
          {sorot ? persen(sorot.jumlah, total) : labelTotal}
        </text>
      </svg>
      <ul className="w-full min-w-0 flex-1 space-y-1" aria-label={`Keterangan ${label}`}>
        {potongan.map((p) => (
          <li key={p.kode}>
            <div
              tabIndex={0}
              onPointerEnter={() => setAktif(p.kode)}
              onPointerLeave={() => setAktif(null)}
              onFocus={() => setAktif(p.kode)}
              onBlur={() => setAktif(null)}
              className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-aksen/60 ${aktif === p.kode ? "bg-slate-50" : ""}`}
            >
              <span className="mt-1 inline-block size-2.5 shrink-0 rounded-sm" style={{ background: p.warna }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-slate-700">{p.nama}</span>
                {p.rincian && <span className="block text-[11px] text-slate-500">{p.rincian}</span>}
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-semibold text-slate-900 tabular-nums">{rupiah(p.jumlah)}</span>
                <span className="block text-[11px] text-slate-500 tabular-nums">{persen(p.jumlah, total)}</span>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
