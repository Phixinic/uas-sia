/*
 * Kueri grafik dashboard Owner. Hanya jurnal DISETUJUI yang dihitung (penyaringan status ada di
 * src/lib/inti/grafik-owner.ts dan di kueri biaya event), sama dengan Buku Besar tahap setelah penyesuaian.
 */
import { db } from "@/lib/server/db";
import { AKUN } from "@/lib/inti/akun";
import { dariDate, hariIni, keDate } from "@/lib/inti/tanggal";
import { biayaEventTerbesar, hitungGrafikKeuangan, rentangGantt, type BarisMutasi, type EventGantt } from "@/lib/inti/grafik-owner";
import type { DbAtauTx } from "@/lib/server/db";

/** Baris mutasi jurnal semua status sampai periode `sampai`, dikelompokkan per periode, akun, sumber, dan status. */
export async function muatBarisMutasi(klien: DbAtauTx, sampai: string): Promise<BarisMutasi[]> {
  const baris = await klien.$queryRaw<{ periode: string; akun: string; sumber: string | null; status: string; debit: bigint; kredit: bigint }[]>`
    SELECT j."periode" AS periode, d."kode_akun" AS akun, j."sumber_tipe"::text AS sumber, j."status"::text AS status,
           SUM(d."debit")::bigint AS debit, SUM(d."kredit")::bigint AS kredit
    FROM "detail_jurnal" d JOIN "jurnal" j ON j."no_jurnal" = d."no_jurnal"
    WHERE j."periode" <= ${sampai}
    GROUP BY 1, 2, 3, 4`;
  return baris.map((b) => ({ periode: b.periode, akun: b.akun, sumber: b.sumber, status: b.status, debit: Number(b.debit), kredit: Number(b.kredit) }));
}

/** Akun aset peralatan dan akun akumulasinya: dari kategori aset, ditambah akun bawaan 1-150 dan 1-151. */
async function akunPeralatan(klien: DbAtauTx) {
  const kategori = await klien.kategoriAset.findMany({ select: { akunAsetKode: true, akunAkumulasiKode: true } });
  return {
    aset: [...new Set([AKUN.PERALATAN, ...kategori.map((k) => k.akunAsetKode)])],
    akumulasi: [...new Set([AKUN.AKUMULASI_PENYUSUTAN, ...kategori.map((k) => k.akunAkumulasiKode)])],
  };
}

/**
 * Biaya per event di rentang periode [dari, sampai]:
 * - crew freelance: baris beban jurnal fee event DISETUJUI (periode jurnal di rentang), lewat laporan fee ke eventnya;
 * - karyawan inhouse: fee akhir slip fee yang dibayar lewat Gaji Bulanan (periode gaji di rentang), hanya bila slip gaji
 *   karyawan itu ikut penggajian yang jurnalnya DISETUJUI. Jumlahnya sama dengan akun 6-240 di periode itu.
 */
export async function muatBiayaEvent(klien: DbAtauTx, dari: string, sampai: string) {
  const [laporan, slipGaji, slipFeeInhouse] = await Promise.all([
    klien.laporanFee.findMany({
      where: { jurnal: { status: "DISETUJUI", sumberTipe: "FEE_EVENT", periodeId: { gte: dari, lte: sampai } } },
      select: { event: { select: { kode: true, nama: true } }, jurnal: { select: { detail: { select: { debit: true, kredit: true, akun: { select: { tipe: true } } } } } } },
    }),
    klien.slipGaji.findMany({
      where: { periodeId: { gte: dari, lte: sampai }, status: "DISETUJUI", penggajian: { status: "DISETUJUI", jurnal: { status: "DISETUJUI" } } },
      select: { periodeId: true, karyawanKode: true },
    }),
    klien.slipFee.findMany({
      where: { periodeGajiId: { gte: dari, lte: sampai } },
      select: { periodeGajiId: true, karyawanKode: true, feeAkhir: true, event: { select: { kode: true, nama: true } } },
    }),
  ]);
  const dibayar = new Set(slipGaji.map((s) => `${s.periodeId}|${s.karyawanKode}`));
  const bagian = [
    ...laporan.map((l) => ({
      kode: l.event.kode,
      nama: l.event.nama,
      freelance: (l.jurnal?.detail ?? []).reduce((s, d) => (d.akun.tipe === "BEBAN" ? s + d.debit - d.kredit : s), 0),
    })),
    ...slipFeeInhouse.filter((s) => dibayar.has(`${s.periodeGajiId}|${s.karyawanKode}`)).map((s) => ({ kode: s.event.kode, nama: s.event.nama, inhouse: s.feeAkhir })),
  ];
  return bagian;
}

/** Event yang beririsan dengan rentang Gantt (bulan sebelum sampai bulan sesudah periode). */
export async function muatEventGantt(klien: DbAtauTx, periode: string): Promise<EventGantt[]> {
  const r = rentangGantt(periode);
  const daftar = await klien.event.findMany({
    where: { tanggalMulai: { lte: keDate(r.sampai) }, tanggalSelesai: { gte: keDate(r.dari) } },
    orderBy: [{ tanggalMulai: "asc" }, { kode: "asc" }],
    select: { kode: true, nama: true, tanggalMulai: true, tanggalSelesai: true, status: true },
  });
  return daftar.map((e) => ({ kode: e.kode, nama: e.nama, mulai: dariDate(e.tanggalMulai), selesai: dariDate(e.tanggalSelesai), status: e.status }));
}

/** Semua data grafik Owner untuk periode terpilih (objek biasa, aman dikirim ke komponen klien). */
export async function dataGrafikOwner(periode: string, klien: DbAtauTx = db) {
  const [baris, akun, alat, gantt] = await Promise.all([
    muatBarisMutasi(klien, periode),
    klien.akun.findMany({ select: { kode: true, nama: true, tipe: true }, orderBy: { kode: "asc" } }),
    akunPeralatan(klien),
    muatEventGantt(klien, periode),
  ]);
  const keuangan = hitungGrafikKeuangan({ baris, akun, sampai: periode, akunAsetPeralatan: alat.aset, akunAkumulasi: alat.akumulasi });
  const event = keuangan.bulan.length
    ? biayaEventTerbesar(await muatBiayaEvent(klien, keuangan.bulan[0], periode))
    : { daftar: [], jumlahEvent: 0, total: 0 };
  return { periode, keuangan, event, gantt: { ...rentangGantt(periode), daftar: gantt, hariIni: hariIni() } };
}

export type DataGrafikOwner = Awaited<ReturnType<typeof dataGrafikOwner>>;
