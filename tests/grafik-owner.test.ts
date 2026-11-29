/*
 * Tes logika murni grafik dashboard Owner (tanpa DB): deret bulan, saldo kas berjalan, pemisahan biaya tetap dan
 * variabel, beban per akun, modal per sumber, nilai peralatan, dan bahwa baris draf, diajukan, atau ditolak tidak ikut.
 */
import { describe, expect, it } from "vitest";
import { biayaEventTerbesar, deretBulan, hitungGrafikKeuangan, lipatPotongan, rentangGantt, type BarisMutasi } from "@/lib/inti/grafik-owner";

const AKUN = [
  { kode: "1-110", nama: "Kas", tipe: "ASET" },
  { kode: "1-150", nama: "Peralatan", tipe: "ASET" },
  { kode: "1-151", nama: "Akumulasi Penyusutan Peralatan", tipe: "KONTRA_ASET" },
  { kode: "3-110", nama: "Modal Pemilik", tipe: "EKUITAS" },
  { kode: "3-120", nama: "Modal Investor", tipe: "EKUITAS" },
  { kode: "3-130", nama: "Modal Hibah", tipe: "EKUITAS" },
  { kode: "2-120", nama: "Utang PPh 21", tipe: "LIABILITAS" },
  { kode: "6-110", nama: "Biaya Penyusutan Peralatan", tipe: "BEBAN" },
  { kode: "6-210", nama: "Biaya Gaji Crew & Produksi Event", tipe: "BEBAN" },
  { kode: "6-220", nama: "Biaya Gaji Administrasi & Umum", tipe: "BEBAN" },
  { kode: "6-230", nama: "Biaya Fee Crew Event (Freelance)", tipe: "BEBAN" },
  { kode: "6-240", nama: "Biaya Upah Event Karyawan", tipe: "BEBAN" },
  { kode: "6-250", nama: "Biaya Bonus Karyawan", tipe: "BEBAN" },
];

const b = (periode: string, akun: string, sumber: string | null, debit: number, kredit: number, status = "DISETUJUI"): BarisMutasi => ({ periode, akun, sumber, status, debit, kredit });

const SAH: BarisMutasi[] = [
  // Januari 2026: setoran pemilik dan investor (barang), beli alat tunai.
  b("2026-01", "1-110", "INVESTASI_KAS", 100_000_000, 0),
  b("2026-01", "3-110", "INVESTASI_KAS", 0, 100_000_000),
  b("2026-01", "1-150", "PEMBELIAN", 30_000_000, 0),
  b("2026-01", "1-110", "PEMBELIAN", 0, 20_000_000),
  b("2026-01", "3-120", "PEMBELIAN", 0, 10_000_000),
  // Februari: gaji (tetap 5 jt, upah event 1 jt, bonus 0,5 jt), PPh 0,2 jt, fee event 2 jt, penyusutan 0,5 jt.
  b("2026-02", "6-210", "PENGGAJIAN", 3_000_000, 0),
  b("2026-02", "6-220", "PENGGAJIAN", 2_000_000, 0),
  b("2026-02", "6-240", "PENGGAJIAN", 1_000_000, 0),
  b("2026-02", "6-250", "PENGGAJIAN", 500_000, 0),
  b("2026-02", "2-120", "PENGGAJIAN", 0, 200_000),
  b("2026-02", "1-110", "PENGGAJIAN", 0, 6_300_000),
  b("2026-02", "6-230", "FEE_EVENT", 2_000_000, 0),
  b("2026-02", "1-110", "FEE_EVENT", 0, 2_000_000),
  b("2026-02", "6-110", "PENYUSUTAN", 500_000, 0),
  b("2026-02", "1-151", "PENYUSUTAN", 0, 500_000),
  // Maret: hibah barang.
  b("2026-03", "1-150", "PEMBELIAN", 4_000_000, 0),
  b("2026-03", "3-130", "PEMBELIAN", 0, 4_000_000),
];

const BELUM_SAH: BarisMutasi[] = ["DRAFT", "DIAJUKAN", "DITOLAK"].flatMap((st) => [
  b("2026-02", "1-110", "INVESTASI_KAS", 9_000_000, 0, st),
  b("2026-02", "3-120", "INVESTASI_KAS", 0, 9_000_000, st),
  b("2026-02", "6-210", "PENGGAJIAN", 7_000_000, 0, st),
  b("2026-02", "6-230", "FEE_EVENT", 7_000_000, 0, st),
  b("2026-02", "1-151", "PENYUSUTAN", 0, 7_000_000, st),
  b("2026-02", "1-150", "PEMBELIAN", 7_000_000, 0, st),
]);

const hitung = (baris: BarisMutasi[], sampai: string) => hitungGrafikKeuangan({ baris, akun: AKUN, sampai, akunAsetPeralatan: ["1-150"], akunAkumulasi: ["1-151"] });

describe("deret bulan grafik Owner", () => {
  it("12 bulan sampai periode, tidak dimulai sebelum jurnal pertama, kosong bila belum ada jurnal", () => {
    expect(deretBulan("2026-11", "2025-01")).toEqual(["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(deretBulan("2025-01", "2025-01")).toEqual(["2025-01"]);
    expect(deretBulan("2025-03", "2025-01")).toEqual(["2025-01", "2025-02", "2025-03"]);
    expect(deretBulan("2024-12", "2025-01")).toEqual([]);
    expect(deretBulan("2026-11", null)).toEqual([]);
  });

  it("rentang Gantt dari awal bulan sebelumnya sampai akhir bulan sesudahnya, melewati pergantian tahun", () => {
    expect(rentangGantt("2026-12")).toEqual({ dari: "2026-11-01", sampai: "2027-01-31", bulan: ["2026-11", "2026-12", "2027-01"] });
    expect(rentangGantt("2025-02")).toEqual({ dari: "2025-01-01", sampai: "2025-03-31", bulan: ["2025-01", "2025-02", "2025-03"] });
  });
});

describe("hitungGrafikKeuangan", () => {
  const g = hitung(SAH, "2026-03");

  it("kas masuk = debit, keluar = kredit, saldo berjalan", () => {
    expect(g.bulan).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(g.kas).toEqual([
      { periode: "2026-01", masuk: 100_000_000, keluar: 20_000_000, saldo: 80_000_000 },
      { periode: "2026-02", masuk: 0, keluar: 8_300_000, saldo: 71_700_000 },
      { periode: "2026-03", masuk: 0, keluar: 0, saldo: 71_700_000 },
    ]);
  });

  it("biaya tetap = gaji tetap; variabel = fee event, upah event, dan bonus; penyusutan tidak ikut", () => {
    expect(g.biayaSdm[1]).toEqual({ periode: "2026-02", tetap: 5_000_000, variabel: 3_500_000 });
    expect(g.biayaSdm[0]).toEqual({ periode: "2026-01", tetap: 0, variabel: 0 });
  });

  it("beban per akun urut terbesar dan totalnya", () => {
    expect(g.beban.map((x) => [x.kode, x.jumlah])).toEqual([
      ["6-210", 3_000_000],
      ["6-220", 2_000_000],
      ["6-230", 2_000_000],
      ["6-240", 1_000_000],
      ["6-110", 500_000],
      ["6-250", 500_000],
    ]);
    expect(g.totalBeban).toBe(9_000_000);
  });

  it("modal per sumber kumulatif sampai periode", () => {
    expect(g.modal.map((m) => [m.label, m.saldo])).toEqual([["Pemilik", 100_000_000], ["Investor", 10_000_000], ["Hibah", 4_000_000]]);
    expect(g.totalModal).toBe(114_000_000);
    expect(hitung(SAH, "2026-02").modal.map((m) => m.saldo)).toEqual([100_000_000, 10_000_000, 0]);
  });

  it("nilai peralatan: perolehan, akumulasi, dan nilai buku akhir bulan", () => {
    expect(g.peralatan).toEqual([
      { periode: "2026-01", perolehan: 30_000_000, akumulasi: 0, nilaiBuku: 30_000_000 },
      { periode: "2026-02", perolehan: 30_000_000, akumulasi: 500_000, nilaiBuku: 29_500_000 },
      { periode: "2026-03", perolehan: 34_000_000, akumulasi: 500_000, nilaiBuku: 33_500_000 },
    ]);
  });

  it("saldo pembuka dibawa dari bulan sebelum deret 12 bulan", () => {
    const panjang = hitung(SAH, "2027-02");
    expect(panjang.bulan[0]).toBe("2026-03");
    expect(panjang.kas[0].saldo).toBe(71_700_000);
    expect(panjang.peralatan[0]).toEqual({ periode: "2026-03", perolehan: 34_000_000, akumulasi: 500_000, nilaiBuku: 33_500_000 });
    // Beban hanya dalam deret (Maret 2026 sampai Februari 2027): beban Februari 2026 tidak ikut.
    expect(panjang.totalBeban).toBe(0);
  });

  it("baris draf, diajukan, dan ditolak tidak mengubah satu angka pun", () => {
    expect(hitung([...SAH, ...BELUM_SAH], "2026-03")).toEqual(g);
    expect(hitung(BELUM_SAH, "2026-03").bulan).toEqual([]);
  });
});

describe("potongan donat dan biaya event", () => {
  it("lebih dari enam akun dilipat ke Lainnya, nilai nol dan negatif dibuang", () => {
    const d = [1, 2, 3, 4, 5, 6, 7, 0, -1].map((n) => ({ kode: `6-${n}`, nama: `Akun ${n}`, jumlah: n * 100 }));
    const p = lipatPotongan(d);
    expect(p.map((x) => x.kode)).toEqual(["6-7", "6-6", "6-5", "6-4", "6-3", "lainnya"]);
    expect(p[5]).toMatchObject({ jumlah: 300, anggota: ["6-2 Akun 2", "6-1 Akun 1"] });
    expect(lipatPotongan(d.slice(0, 3)).map((x) => x.kode)).toEqual(["6-3", "6-2", "6-1"]);
  });

  it("biaya event digabung dari freelance dan inhouse, diurut, dan dibatasi", () => {
    const h = biayaEventTerbesar(
      [
        { kode: "EVT-2", nama: "B", freelance: 100 },
        { kode: "EVT-1", nama: "A", freelance: 300 },
        { kode: "EVT-2", nama: "B", inhouse: 250 },
        { kode: "EVT-3", nama: "C", freelance: 50 },
      ],
      2,
    );
    expect(h.daftar).toEqual([
      { kode: "EVT-2", nama: "B", freelance: 100, inhouse: 250, total: 350 },
      { kode: "EVT-1", nama: "A", freelance: 300, inhouse: 0, total: 300 },
    ]);
    expect(h.jumlahEvent).toBe(3);
    expect(h.total).toBe(700);
  });
});
