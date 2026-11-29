/*
 * Bagian grafik dashboard Owner. Semua angka dari jurnal DISETUJUI (src/lib/data/pelaporan/grafik-owner.ts) dan
 * mengikuti periode yang dipilih di kepala halaman. Tiap grafik punya judul, keterangan, keadaan kosong, nilai yang bisa
 * dibaca saat disorot atau difokus, dan tabel padanan di bawahnya.
 */
import type { ReactNode } from "react";
import { rupiah, labelPeriode } from "@/lib/format";
import { lipatPotongan } from "@/lib/inti/grafik-owner";
import type { DataGrafikOwner } from "@/lib/data/pelaporan/grafik-owner";
import Tabel from "@/komponen/ui/Tabel";
import GrafikBulanan from "@/komponen/dashboard/grafik/GrafikBulanan";
import Donat from "@/komponen/dashboard/grafik/Donat";
import BatangMendatar from "@/komponen/dashboard/grafik/BatangMendatar";
import Gantt from "@/komponen/dashboard/grafik/Gantt";
import { WARNA_LAINNYA, WARNA_SERI, persen } from "@/komponen/dashboard/grafik/gaya";

type Antre = { kunci: string; label: string; jumlah: number; href: string };

function KartuGrafik({ id, judul, keterangan, kosong, tabel, className = "", children }: { id: string; judul: string; keterangan: ReactNode; kosong?: string | null; tabel?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <section className={`kartu flex min-w-0 flex-col ${className}`} aria-labelledby={`${id}-judul`}>
      <h3 id={`${id}-judul`} className="judul-kartu">{judul}</h3>
      <p className="mt-0.5 mb-3 text-xs text-slate-500">{keterangan}</p>
      {kosong ? <p className="flex flex-1 items-center justify-center rounded-lg bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">{kosong}</p> : children}
      {!kosong && tabel && (
        <details className="mt-3 text-[13px]">
          <summary className="cursor-pointer text-xs font-semibold text-aksen hover:underline">Lihat tabel</summary>
          <div className="mt-2">{tabel}</div>
        </details>
      )}
    </section>
  );
}

/** Tabel padanan deret bulanan: satu baris per bulan, satu kolom per seri. */
function TabelBulanan({ label, bulan, kolom }: { label: string; bulan: string[]; kolom: { judul: string; nilai: number[] }[] }) {
  return (
    <Tabel label={label}>
      <thead>
        <tr>
          <th>Bulan</th>
          {kolom.map((k) => (
            <th key={k.judul} className="kolom-angka">{k.judul}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {bulan.map((p, i) => (
          <tr key={p}>
            <td className="whitespace-nowrap">{labelPeriode(p)}</td>
            {kolom.map((k) => (
              <td key={k.judul} className="kolom-angka">{rupiah(k.nilai[i])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </Tabel>
  );
}

export default function GrafikOwner({ data, antre }: { data: DataGrafikOwner; antre: Antre[] }) {
  const { keuangan: k, event, gantt, periode } = data;
  const bulan = k.bulan;
  const rentang = bulan.length ? (bulan.length === 1 ? labelPeriode(bulan[0]) : `${labelPeriode(bulan[0])} sampai ${labelPeriode(bulan[bulan.length - 1])}`) : labelPeriode(periode);
  const tanpaJurnal = bulan.length ? null : `Belum ada jurnal yang disetujui sampai ${labelPeriode(periode)}.`;
  const nol = (xs: number[]) => xs.every((x) => x === 0);

  const kasMasuk = k.kas.map((x) => x.masuk);
  const kasKeluar = k.kas.map((x) => x.keluar);
  const tetap = k.biayaSdm.map((x) => x.tetap);
  const variabel = k.biayaSdm.map((x) => x.variabel);
  const nilaiBuku = k.peralatan.map((x) => x.nilaiBuku);
  const akumulasi = k.peralatan.map((x) => x.akumulasi);

  const beban = lipatPotongan(k.beban.map((b) => ({ kode: b.kode, nama: b.nama, jumlah: b.jumlah })));
  const potonganBeban = beban.map((b, i) => ({
    kode: b.kode,
    nama: b.kode === "lainnya" ? `Lainnya (${b.anggota.length} akun)` : `${b.kode} ${b.nama}`,
    jumlah: b.jumlah,
    warna: b.kode === "lainnya" ? WARNA_LAINNYA : WARNA_SERI[i],
    rincian: b.anggota.length ? b.anggota.join(", ") : undefined,
  }));
  const potonganModal = k.modal.map((m, i) => ({ kode: m.kode, nama: `${m.label} (${m.kode})`, jumlah: m.saldo, warna: WARNA_SERI[i] }));
  const antreAda = antre.filter((a) => a.jumlah > 0).sort((a, b) => b.jumlah - a.jumlah);

  return (
    <section aria-labelledby="grafik-owner-judul" className="space-y-4">
      <div>
        <h2 id="grafik-owner-judul" className="judul-kartu text-base">Grafik keuangan</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Deret bulanan {rentang}. Hanya jurnal yang sudah disetujui; draf, yang diajukan, dan yang ditolak tidak dihitung. Aplikasi tidak mencatat pendapatan penjualan, jadi tidak ada grafik laba rugi.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <KartuGrafik
          id="grafik-saldo-kas"
          judul="Saldo kas akhir bulan"
          keterangan="Saldo akun 1-110 Kas di akhir tiap bulan, sama dengan Buku Besar Kas."
          kosong={tanpaJurnal}
          tabel={<TabelBulanan label="Tabel saldo kas akhir bulan" bulan={bulan} kolom={[{ judul: "Saldo akhir (Rp)", nilai: k.kas.map((x) => x.saldo) }]} />}
        >
          <GrafikBulanan label="Saldo kas akhir bulan" bulan={bulan} bentuk="garis" seri={[{ kunci: "saldo", nama: "Saldo kas", warna: WARNA_SERI[0], nilai: k.kas.map((x) => x.saldo) }]} />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-arus-kas"
          judul="Kas masuk dan kas keluar"
          keterangan="Debit (masuk) dan kredit (keluar) akun 1-110 Kas per bulan. Kas masuk berasal dari setoran modal dan penjualan aset."
          kosong={tanpaJurnal ?? (nol(kasMasuk) && nol(kasKeluar) ? `Tidak ada mutasi kas ${rentang}.` : null)}
          tabel={<TabelBulanan label="Tabel kas masuk dan keluar" bulan={bulan} kolom={[{ judul: "Masuk (Rp)", nilai: kasMasuk }, { judul: "Keluar (Rp)", nilai: kasKeluar }]} />}
        >
          <GrafikBulanan
            label="Kas masuk dan kas keluar per bulan"
            bulan={bulan}
            bentuk="batang"
            seri={[
              { kunci: "masuk", nama: "Kas masuk", warna: WARNA_SERI[0], nilai: kasMasuk },
              { kunci: "keluar", nama: "Kas keluar", warna: WARNA_SERI[1], nilai: kasKeluar },
            ]}
          />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-biaya-sdm"
          judul="Biaya SDM: tetap dan variabel"
          keterangan="Biaya tetap: gaji tetap karyawan inhouse dari Setting Gaji (gaji pokok dan tunjangan, sesudah potongan absen). Biaya variabel: fee crew event freelance, upah event karyawan inhouse (6-240), dan bonus (6-250). Penyusutan dan perlengkapan tidak termasuk."
          kosong={tanpaJurnal ?? (nol(tetap) && nol(variabel) ? `Belum ada gaji atau fee event yang disetujui ${rentang}.` : null)}
          tabel={<TabelBulanan label="Tabel biaya SDM tetap dan variabel" bulan={bulan} kolom={[{ judul: "Tetap (Rp)", nilai: tetap }, { judul: "Variabel (Rp)", nilai: variabel }, { judul: "Jumlah (Rp)", nilai: tetap.map((t, i) => t + variabel[i]) }]} />}
        >
          <GrafikBulanan
            label="Biaya SDM tetap dan variabel per bulan"
            bulan={bulan}
            bentuk="tumpuk"
            labelTotal="Jumlah biaya SDM"
            seri={[
              { kunci: "tetap", nama: "Biaya tetap", warna: WARNA_SERI[0], nilai: tetap },
              { kunci: "variabel", nama: "Biaya variabel", warna: WARNA_SERI[1], nilai: variabel },
            ]}
          />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-beban"
          judul="Komposisi beban"
          keterangan={`Mutasi bersih tiap akun beban ${rentang}, sama dengan Neraca Saldo. Lima akun terbesar tampil terpisah, sisanya digabung menjadi Lainnya.`}
          kosong={tanpaJurnal ?? (k.beban.length ? null : `Belum ada beban ${rentang}.`)}
          tabel={
            <Tabel label="Tabel komposisi beban">
              <thead>
                <tr>
                  <th>Akun</th>
                  <th className="kolom-angka">Jumlah (Rp)</th>
                  <th className="kolom-angka">Porsi</th>
                </tr>
              </thead>
              <tbody>
                {k.beban.map((b) => (
                  <tr key={b.kode}>
                    <td>{b.kode} {b.nama}</td>
                    <td className="kolom-angka">{rupiah(b.jumlah)}</td>
                    <td className="kolom-angka">{persen(b.jumlah, k.totalBeban)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total beban</td>
                  <td className="kolom-angka">{rupiah(k.totalBeban)}</td>
                  <td className="kolom-angka">100%</td>
                </tr>
              </tfoot>
            </Tabel>
          }
        >
          <Donat label="Komposisi beban" potongan={potonganBeban} labelTotal="Total beban" />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-antre"
          judul="Menunggu keputusan Owner"
          keterangan="Jumlah pengajuan per jenis, semua periode. Klik baris untuk membuka halamannya."
          kosong={antreAda.length ? null : "Tidak ada pengajuan yang menunggu keputusan Owner."}
        >
          <BatangMendatar
            label="Pengajuan menunggu keputusan Owner per jenis"
            baris={antreAda.map((a) => ({ kunci: a.kunci, label: a.label, href: a.href, teksNilai: `${a.jumlah} pengajuan`, segmen: [{ nama: a.label, nilai: a.jumlah, warna: WARNA_SERI[0] }] }))}
          />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-modal"
          judul="Sumber modal"
          keterangan={`Saldo akun modal sampai akhir ${labelPeriode(periode)}, akumulasi sejak awal: Pemilik (3-110), Investor (3-120), dan Hibah (3-130).`}
          kosong={k.totalModal > 0 ? null : `Belum ada modal yang tercatat sampai ${labelPeriode(periode)}.`}
          tabel={
            <Tabel label="Tabel sumber modal">
              <thead>
                <tr>
                  <th>Sumber</th>
                  <th className="kolom-angka">Saldo (Rp)</th>
                  <th className="kolom-angka">Porsi</th>
                </tr>
              </thead>
              <tbody>
                {k.modal.map((m) => (
                  <tr key={m.kode}>
                    <td>{m.label} ({m.kode} {m.nama})</td>
                    <td className="kolom-angka">{rupiah(m.saldo)}</td>
                    <td className="kolom-angka">{persen(m.saldo, k.totalModal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total modal</td>
                  <td className="kolom-angka">{rupiah(k.totalModal)}</td>
                  <td className="kolom-angka">100%</td>
                </tr>
              </tfoot>
            </Tabel>
          }
        >
          <Donat label="Sumber modal" potongan={potonganModal} labelTotal="Total modal" />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-gantt"
          className="lg:col-span-2"
          judul="Jadwal event"
          keterangan={`Event ${labelPeriode(gantt.bulan[0])} sampai ${labelPeriode(gantt.bulan[2])}, dari tanggal mulai sampai selesai. Klik event untuk membuka rinciannya.`}
          kosong={gantt.daftar.length ? null : `Tidak ada event ${labelPeriode(gantt.bulan[0])} sampai ${labelPeriode(gantt.bulan[2])}.`}
        >
          <Gantt dari={gantt.dari} sampai={gantt.sampai} bulan={gantt.bulan} daftar={gantt.daftar} hariIni={gantt.hariIni} />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-biaya-event"
          judul="Biaya event terbesar"
          keterangan={`Fee crew freelance dan upah event karyawan inhouse yang sudah dijurnal ${rentang}.${event.jumlahEvent > event.daftar.length ? ` ${event.daftar.length} dari ${event.jumlahEvent} event, total semua event ${rupiah(event.total)}.` : ""} Klik event untuk membuka rinciannya.`}
          kosong={tanpaJurnal ?? (event.daftar.length ? null : `Belum ada biaya event yang disetujui ${rentang}.`)}
        >
          <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Keterangan warna">
            <li className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm" style={{ background: WARNA_SERI[0] }} aria-hidden />Crew freelance</li>
            <li className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm" style={{ background: WARNA_SERI[1] }} aria-hidden />Karyawan inhouse</li>
          </ul>
          <BatangMendatar
            label="Biaya per event"
            baris={event.daftar.map((e) => ({
              kunci: e.kode,
              label: e.nama,
              sublabel: e.kode,
              href: `/fee-event/event?lihat=${e.kode}`,
              teksNilai: rupiah(e.total),
              rincian: `Crew freelance ${rupiah(e.freelance)}, karyawan inhouse ${rupiah(e.inhouse)}`,
              segmen: [
                { nama: "Crew freelance", nilai: e.freelance, warna: WARNA_SERI[0] },
                { nama: "Karyawan inhouse", nilai: e.inhouse, warna: WARNA_SERI[1] },
              ],
            }))}
          />
        </KartuGrafik>

        <KartuGrafik
          id="grafik-peralatan"
          judul="Nilai peralatan"
          keterangan="Harga perolehan peralatan di akhir tiap bulan, dibagi menjadi nilai buku dan akumulasi penyusutan (akun 1-150 dan 1-151)."
          kosong={tanpaJurnal ?? (k.peralatan.every((x) => x.perolehan === 0) ? `Belum ada peralatan ${rentang}.` : null)}
          tabel={<TabelBulanan label="Tabel nilai peralatan" bulan={bulan} kolom={[{ judul: "Nilai buku (Rp)", nilai: nilaiBuku }, { judul: "Akumulasi (Rp)", nilai: akumulasi }, { judul: "Perolehan (Rp)", nilai: k.peralatan.map((x) => x.perolehan) }]} />}
        >
          <GrafikBulanan
            label="Nilai buku dan akumulasi penyusutan peralatan per bulan"
            bulan={bulan}
            bentuk="tumpuk"
            labelTotal="Harga perolehan"
            seri={[
              { kunci: "buku", nama: "Nilai buku", warna: WARNA_SERI[0], nilai: nilaiBuku },
              { kunci: "akumulasi", nama: "Akumulasi penyusutan", warna: WARNA_SERI[1], nilai: akumulasi },
            ]}
          />
        </KartuGrafik>
      </div>
    </section>
  );
}
