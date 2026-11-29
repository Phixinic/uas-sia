"use client";

/*
 * Grafik deret bulanan SVG: garis berarea (satu seri), batang berdampingan, atau batang bertumpuk.
 * Lebar mengikuti wadahnya (ResizeObserver) supaya huruf sumbu tetap berukuran asli di HP. Nilai tiap bulan bisa dibaca
 * dengan menyorot (garis bantu vertikal atau pita bulan), mengetuk di layar sentuh (tooltip tetap terbuka sampai
 * mengetuk di luar grafik), atau dengan fokus keyboard lalu panah kiri dan kanan; isi tooltip yang sama diumumkan
 * lewat wilayah aria-live. Tabel padanannya dirender di luar komponen ini.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { rupiah, labelPeriode } from "@/lib/format";
import { TINTA, bulanPendek, rupiahRingkas, skalaRapi } from "@/komponen/dashboard/grafik/gaya";

export type SeriBulanan = { kunci: string; nama: string; warna: string; nilai: number[] };

type Props = {
  /** Nama grafik untuk pembaca layar. */
  label: string;
  bulan: string[];
  seri: SeriBulanan[];
  bentuk: "garis" | "batang" | "tumpuk";
  /** Label baris jumlah di tooltip bentuk tumpuk, misalnya "Harga perolehan". */
  labelTotal?: string;
};

const TINGGI = 240;
const ATAS = 14;
const BAWAH = 28;
const KANAN = 8;

/** Jalur batang dengan sudut membulat 4 px di ujung data dan siku di sisi dasar. */
function jalurBatang(x: number, y: number, w: number, h: number, bulat: boolean) {
  if (h <= 0) return "";
  const r = bulat ? Math.min(4, w / 2, h) : 0;
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export default function GrafikBulanan({ label, bulan, seri, bentuk, labelTotal = "Jumlah" }: Props) {
  const wadah = useRef<HTMLDivElement>(null);
  const [lebar, setLebar] = useState(0);
  const [aktif, setAktif] = useState<number | null>(null);
  const idTerang = useId();

  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLebar(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = bulan.length;
  const totalBulan = bulan.map((_, i) => seri.reduce((s, x) => s + x.nilai[i], 0));
  const maks = Math.max(0, ...(bentuk === "tumpuk" ? totalBulan : seri.flatMap((s) => s.nilai)));
  const { atas, langkah } = skalaRapi(maks);
  const garisBantu: number[] = [];
  for (let v = 0; v <= atas + 1e-6; v += langkah) garisBantu.push(v);
  const kiri = Math.max(...garisBantu.map((v) => rupiahRingkas(v).length)) * 6.2 + 10;
  const lebarPlot = Math.max(lebar - kiri - KANAN, 10);
  const tinggiPlot = TINGGI - ATAS - BAWAH;
  const pita = n ? lebarPlot / n : 0;
  const y = (v: number) => ATAS + tinggiPlot - (v / atas) * tinggiPlot;
  const tengah = (i: number) => kiri + pita * i + pita / 2;
  // Label bulan dijarangkan bila pita terlalu sempit (sekitar 44 px per label), bulan terakhir selalu tampil.
  const loncat = Math.max(1, Math.ceil(44 / Math.max(pita, 1)));
  const tampilLabel = (i: number) => (n - 1 - i) % loncat === 0;

  const pilih = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - kiri) / pita);
    setAktif(i >= 0 && i < n ? i : null);
  };
  const tekan = (e: KeyboardEvent<HTMLDivElement>) => {
    const ke = { ArrowLeft: -1, ArrowRight: 1 }[e.key as string];
    if (ke) {
      e.preventDefault();
      setAktif((a) => Math.min(n - 1, Math.max(0, (a ?? n) + ke)));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setAktif(e.key === "Home" ? 0 : n - 1);
    } else if (e.key === "Escape") setAktif(null);
  };

  const ringkasan = (i: number) =>
    `${labelPeriode(bulan[i])}: ${seri.map((s) => `${s.nama} ${rupiah(s.nilai[i])}`).join(", ")}${bentuk === "tumpuk" && seri.length > 1 ? `, ${labelTotal} ${rupiah(totalBulan[i])}` : ""}`;

  const lebarBatang = bentuk === "batang" ? Math.min(24, (pita * 0.7 - 2 * (seri.length - 1)) / seri.length) : Math.min(24, pita * 0.6);

  return (
    <div>
      {seri.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Keterangan warna">
          {seri.map((s) => (
            <li key={s.kunci} className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-sm" style={{ background: s.warna }} aria-hidden />
              {s.nama}
            </li>
          ))}
        </ul>
      )}
      <div
        ref={wadah}
        className="relative rounded-md outline-none focus-visible:ring-2 focus-visible:ring-aksen/60"
        style={{ height: TINGGI }}
        tabIndex={0}
        role="group"
        aria-label={`${label}. Tekan panah kiri atau kanan untuk membaca nilai per bulan.`}
        aria-describedby={idTerang}
        onKeyDown={tekan}
        onFocus={() => setAktif((a) => a ?? n - 1)}
        onBlur={() => setAktif(null)}
      >
        {lebar > 0 && n > 0 && (
          <svg width={lebar} height={TINGGI} className="block touch-pan-y select-none" onPointerMove={pilih} onPointerDown={pilih} onPointerLeave={(e) => e.pointerType === "mouse" && setAktif(null)} aria-hidden>
            {aktif !== null && bentuk !== "garis" && <rect x={kiri + pita * aktif} y={ATAS} width={pita} height={tinggiPlot} fill={TINTA.sorot} />}
            {garisBantu.map((v) => (
              <g key={v}>
                <line x1={kiri} x2={kiri + lebarPlot} y1={y(v)} y2={y(v)} stroke={v === 0 ? TINTA.sumbu : TINTA.grid} strokeWidth={1} shapeRendering="crispEdges" />
                <text x={kiri - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={TINTA.teks} style={{ fontVariantNumeric: "tabular-nums" }}>
                  {rupiahRingkas(v)}
                </text>
              </g>
            ))}
            {bulan.map((p, i) =>
              tampilLabel(i) ? (
                <text key={p} x={tengah(i)} y={TINGGI - 8} textAnchor="middle" fontSize={11} fill={aktif === i ? TINTA.utama : TINTA.teks} fontWeight={aktif === i ? 600 : 400}>
                  {bulanPendek(p)}
                </text>
              ) : null,
            )}

            {bentuk === "garis" &&
              seri.map((s) => {
                const titik = s.nilai.map((v, i) => [tengah(i), y(v)] as const);
                const garis = titik.map(([x, yy], i) => `${i ? "L" : "M"}${x},${yy}`).join("");
                const area = `${garis}L${titik[titik.length - 1][0]},${y(0)}L${titik[0][0]},${y(0)}Z`;
                const [xa, ya] = titik[titik.length - 1];
                // Satu bulan saja (awal data): garis tanpa panjang tidak terbaca, jadi nilainya digambar sebagai satu batang.
                if (n === 1) {
                  const v = Math.max(s.nilai[0], 0);
                  return (
                    <g key={s.kunci}>
                      <path d={jalurBatang(xa - 12, y(v), 24, y(0) - y(v), true)} fill={s.warna} />
                      <text x={xa} y={Math.max(y(v) - 8, 11)} textAnchor="middle" fontSize={11} fontWeight={600} fill={TINTA.utama}>
                        {rupiahRingkas(s.nilai[0])}
                      </text>
                    </g>
                  );
                }
                return (
                  <g key={s.kunci}>
                    <path d={area} fill={s.warna} opacity={0.1} />
                    <path d={garis} fill="none" stroke={s.warna} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                    <circle cx={xa} cy={ya} r={4} fill={s.warna} stroke="#fff" strokeWidth={2} />
                    <text x={Math.min(xa, kiri + lebarPlot)} y={Math.max(ya - 10, 11)} textAnchor={n === 1 ? "middle" : "end"} fontSize={11} fontWeight={600} fill={TINTA.utama}>
                      {rupiahRingkas(s.nilai[n - 1])}
                    </text>
                  </g>
                );
              })}

            {bentuk === "batang" &&
              bulan.map((p, i) =>
                seri.map((s, k) => {
                  const total = seri.length * lebarBatang + (seri.length - 1) * 2;
                  const x = tengah(i) - total / 2 + k * (lebarBatang + 2);
                  const v = Math.max(s.nilai[i], 0);
                  return <path key={`${p}-${s.kunci}`} d={jalurBatang(x, y(v), lebarBatang, y(0) - y(v), true)} fill={s.warna} />;
                }),
              )}

            {bentuk === "tumpuk" &&
              bulan.map((p, i) => {
                let dasar = 0;
                const ada = seri.map((s) => Math.max(s.nilai[i], 0));
                const teratas = ada.reduce((t, v, k) => (v > 0 ? k : t), -1);
                return seri.map((s, k) => {
                  const v = ada[k];
                  if (v <= 0) return null;
                  const y0 = y(dasar);
                  const y1 = y(dasar + v);
                  dasar += v;
                  // Celah 2 px warna permukaan di antara segmen: segmen atas dipendekkan 2 px dari sisi bawahnya.
                  const celah = k > 0 && ada.slice(0, k).some((x) => x > 0) ? 2 : 0;
                  return <path key={`${p}-${s.kunci}`} d={jalurBatang(tengah(i) - lebarBatang / 2, y1, lebarBatang, Math.max(y0 - y1 - celah, 0.5), k === teratas)} fill={s.warna} />;
                });
              })}

            {aktif !== null && bentuk === "garis" && (
              <g>
                <line x1={tengah(aktif)} x2={tengah(aktif)} y1={ATAS} y2={y(0)} stroke={TINTA.teks} strokeWidth={1} shapeRendering="crispEdges" />
                {seri.map((s) => (
                  <circle key={s.kunci} cx={tengah(aktif)} cy={y(s.nilai[aktif])} r={4.5} fill={s.warna} stroke="#fff" strokeWidth={2} />
                ))}
              </g>
            )}
          </svg>
        )}
        {aktif !== null && lebar > 0 && (
          <div
            className="pointer-events-none absolute top-1 z-10 w-max max-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-[var(--shadow-melayang)]"
            style={{ left: Math.min(Math.max(tengah(aktif) - 100, 0), Math.max(lebar - 220, 0)) }}
          >
            <div className="mb-1 font-semibold text-slate-900">{labelPeriode(bulan[aktif])}</div>
            {seri.map((s) => (
              <div key={s.kunci} className="flex items-center gap-2">
                <span className="inline-block h-0.5 w-3 rounded" style={{ background: s.warna }} aria-hidden />
                <span className="font-semibold text-slate-900 tabular-nums">{rupiah(s.nilai[aktif])}</span>
                <span className="text-slate-500">{s.nama}</span>
              </div>
            ))}
            {bentuk === "tumpuk" && seri.length > 1 && (
              <div className="mt-1 border-t border-slate-100 pt-1">
                <span className="font-semibold text-slate-900 tabular-nums">{rupiah(totalBulan[aktif])}</span> <span className="text-slate-500">{labelTotal}</span>
              </div>
            )}
          </div>
        )}
        <p id={idTerang} className="sr-only" aria-live="polite">
          {aktif !== null ? ringkasan(aktif) : ""}
        </p>
      </div>
    </div>
  );
}
