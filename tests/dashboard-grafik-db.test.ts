/*
 * Tes integrasi angka grafik dashboard Owner (UJI_DB=1) terhadap data contoh Januari 2025 sampai Desember 2026:
 * saldo kas per bulan, kas masuk dan keluar, biaya SDM tetap dan variabel, beban per akun, modal per sumber, nilai
 * peralatan, dan biaya event harus sama dengan Buku Besar dan Neraca Saldo (saldoAkun, muatJurnalBuku + buku-besar.ts).
 * Lalu jurnal DRAFT, DIAJUKAN, dan DITOLAK ditambahkan dan grafik harus tetap sama persis.
 * PERHATIAN: database DATABASE_URL dikosongkan dan diisi data contoh, lalu diisi ulang dengan data uji sesudah tes.
 */
import "dotenv/config";
import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const aktif = process.env.UJI_DB === "1";
const seedUji = () => execSync("npx tsx prisma/seed.ts", { env: { ...process.env, SEED_PAKSA: "1" }, stdio: "pipe" });
const dataContoh = () => execSync("npx tsx prisma/bangun-ulang-setahun.ts", { env: { ...process.env, SAYA_YAKIN: "1" }, stdio: "pipe" });

describe.runIf(aktif)("grafik dashboard Owner sama dengan buku besar (data contoh)", async () => {
  const { db } = await import("@/lib/server/db");
  const { dataGrafikOwner, muatBiayaEvent } = await import("@/lib/data/pelaporan/grafik-owner");
  const { dataDashboard } = await import("@/lib/data/pelaporan/dashboard");
  const { saldoAkun, muatJurnalBuku } = await import("@/lib/server/jurnal");
  const { mutasi, neracaSaldo } = await import("@/lib/inti/buku-besar");
  const { daftarPeriode } = await import("@/lib/inti/tanggal");

  beforeAll(() => dataContoh(), 300_000);
  afterAll(async () => {
    await db.$disconnect();
    seedUji();
  }, 120_000);

  const SEMUA = daftarPeriode("2025-01", "2026-12");

  it("tiap periode 2025-01 sampai 2026-12: kas, biaya SDM, beban, modal, peralatan, dan biaya event = buku besar", async () => {
    const jurnal = await muatJurnalBuku(db);
    const akun = await db.akun.findMany({ select: { kode: true, tipe: true } });
    const beban = akun.filter((a) => a.tipe === "BEBAN").map((a) => a.kode);
    const net = (kode: string, dari: string | null, sampai: string) => {
      const m = mutasi(jurnal, kode, dari, sampai);
      return m.debit - m.kredit;
    };
    const jumlah = (kode: string[], dari: string, sampai: string) => kode.reduce((s, k) => s + net(k, dari, sampai), 0);

    for (const P of SEMUA) {
      const g = await dataGrafikOwner(P);
      const k = g.keuangan;
      // Deret 12 bulan sampai P, mulai dari Januari 2025 (jurnal pertama) untuk periode tahun pertama.
      expect(k.bulan[k.bulan.length - 1], P).toBe(P);
      expect(k.bulan.length, P).toBe(Math.min(12, SEMUA.indexOf(P) + 1));
      const awal = k.bulan[0];

      expect(k.kas[k.kas.length - 1].saldo, `${P} kartu saldo kas`).toBe(await saldoAkun(db, "1-110", P));
      k.bulan.forEach((m, i) => {
        const kas = mutasi(jurnal, "1-110", m, m);
        expect(k.kas[i], `${P} kas ${m}`).toEqual({ periode: m, masuk: kas.debit, keluar: kas.kredit, saldo: net("1-110", null, m) });
        expect(k.biayaSdm[i], `${P} biaya SDM ${m}`).toEqual({ periode: m, tetap: jumlah(["6-210", "6-220"], m, m), variabel: jumlah(["6-230", "6-240", "6-250"], m, m) });
        const perolehan = net("1-150", null, m);
        const akumulasi = -net("1-151", null, m);
        expect(k.peralatan[i], `${P} peralatan ${m}`).toEqual({ periode: m, perolehan, akumulasi, nilaiBuku: perolehan - akumulasi });
      });
      expect(k.peralatan[k.peralatan.length - 1].perolehan, P).toBe(await saldoAkun(db, "1-150", P));
      expect(k.peralatan[k.peralatan.length - 1].akumulasi, P).toBe(await saldoAkun(db, "1-151", P));

      const harapBeban = beban.map((kode) => [kode, net(kode, awal, P)] as const).filter(([, n]) => n !== 0);
      expect(Object.fromEntries(k.beban.map((b) => [b.kode, b.jumlah])), `${P} beban`).toEqual(Object.fromEntries(harapBeban));
      expect(k.totalBeban, P).toBe(harapBeban.reduce((s, [, n]) => s + n, 0));

      for (const m of k.modal) expect(m.saldo, `${P} modal ${m.kode}`).toBe(await saldoAkun(db, m.kode, P));
      expect(k.totalModal, P).toBe(k.modal.reduce((s, m) => s + m.saldo, 0));

      // Biaya event (semua event, bukan hanya delapan teratas) = fee crew freelance 6-230 + upah event karyawan 6-240.
      expect(g.event.total, `${P} biaya event`).toBe(jumlah(["6-230", "6-240"], awal, P));
      expect(g.event.daftar.length, P).toBe(Math.min(8, g.event.jumlahEvent));
    }
  }, 300_000);

  it("beban 12 bulan pertama sama dengan Neraca Saldo, dan kas akhir Desember 2026 sama dengan data contoh", async () => {
    const jurnal = await muatJurnalBuku(db);
    const ns = neracaSaldo(jurnal, [], "2025-12");
    const akun = await db.akun.findMany({ where: { tipe: "BEBAN" }, select: { kode: true } });
    const harap = ns.baris.filter((b) => akun.some((a) => a.kode === b.kode)).reduce((s, b) => s + b.debit - b.kredit, 0);
    const g = await dataGrafikOwner("2025-12");
    expect(g.keuangan.bulan[0]).toBe("2025-01");
    expect(g.keuangan.totalBeban).toBe(harap);
    expect(harap).toBeGreaterThan(0);
    expect((await dataGrafikOwner("2026-12")).keuangan.kas.at(-1)?.saldo).toBe(169_419_861);
  });

  it("periode tanpa data: sebelum jurnal pertama kosong; sesudah data terakhir saldo dibawa tanpa mutasi", async () => {
    const kosong = await dataGrafikOwner("2024-12");
    expect(kosong.keuangan.bulan).toEqual([]);
    expect(kosong.keuangan.beban).toEqual([]);
    expect(kosong.keuangan.totalModal).toBe(0);
    expect(kosong.event.daftar).toEqual([]);

    const sesudah = await dataGrafikOwner("2027-03");
    const k = sesudah.keuangan;
    expect(k.bulan[0]).toBe("2026-04");
    const saldoDes = await saldoAkun(db, "1-110", "2026-12");
    for (const t of k.kas.filter((x) => x.periode > "2026-12")) expect(t).toEqual({ periode: t.periode, masuk: 0, keluar: 0, saldo: saldoDes });
  });

  it("jurnal draf, diajukan, dan ditolak tidak mengubah grafik; jurnal yang sama berstatus disetujui mengubahnya", async () => {
    const owner = await db.pengguna.findUniqueOrThrow({ where: { namaPengguna: "owner" } });
    const sebelum = { jun: await dataGrafikOwner("2026-06"), des: await dataGrafikOwner("2026-12") };
    const eventJun = await muatBiayaEvent(db, "2026-06", "2026-06");
    // Jurnal seimbang yang menyentuh semua akun grafik: kas, peralatan, akumulasi, beban tetap dan variabel, modal investor.
    const detail = [
      { noUrut: 1, akunKode: "1-110", debit: 4_000_000, kredit: 0 },
      { noUrut: 2, akunKode: "6-210", debit: 5_000_000, kredit: 0 },
      { noUrut: 3, akunKode: "6-240", debit: 1_000_000, kredit: 0 },
      { noUrut: 4, akunKode: "1-150", debit: 2_000_000, kredit: 0 },
      { noUrut: 5, akunKode: "3-120", debit: 0, kredit: 8_000_000 },
      { noUrut: 6, akunKode: "1-151", debit: 0, kredit: 4_000_000 },
    ];
    const nomor = ["JU-UJI-GRF-1", "JU-UJI-GRF-2", "JU-UJI-GRF-3", "JU-UJI-GRF-4"];
    const status = ["DRAFT", "DIAJUKAN", "DITOLAK"] as const;
    try {
      for (const [i, st] of status.entries()) {
        await db.jurnal.create({
          data: {
            no: nomor[i],
            tanggal: new Date("2026-06-15T00:00:00Z"),
            periodeId: "2026-06",
            jenis: "UMUM",
            keterangan: `Uji grafik ${st}`,
            status: st,
            sumberTipe: i === 1 ? "FEE_EVENT" : "PENGGAJIAN",
            alasanTolak: st === "DITOLAK" ? "uji" : null,
            dibuatOlehId: owner.id,
            detail: { create: detail },
          },
        });
      }
      expect(await dataGrafikOwner("2026-06")).toEqual(sebelum.jun);
      expect(await dataGrafikOwner("2026-12")).toEqual(sebelum.des);
      expect(await muatBiayaEvent(db, "2026-06", "2026-06")).toEqual(eventJun);

      // Kontrol: jurnal yang sama berstatus DISETUJUI langsung terlihat, jadi kesamaan di atas bukan kebetulan.
      await db.jurnal.create({
        data: { no: nomor[3], tanggal: new Date("2026-06-15T00:00:00Z"), periodeId: "2026-06", jenis: "UMUM", keterangan: "Uji grafik DISETUJUI", status: "DISETUJUI", sumberTipe: "PENGGAJIAN", dibuatOlehId: owner.id, disetujuiOlehId: owner.id, disetujuiPada: new Date(), detail: { create: detail } },
      });
      const sesudah = await dataGrafikOwner("2026-06");
      const s0 = sebelum.jun.keuangan;
      const s1 = sesudah.keuangan;
      expect(s1.kas.at(-1)!.saldo - s0.kas.at(-1)!.saldo).toBe(4_000_000);
      expect(s1.biayaSdm.at(-1)!.tetap - s0.biayaSdm.at(-1)!.tetap).toBe(5_000_000);
      expect(s1.biayaSdm.at(-1)!.variabel - s0.biayaSdm.at(-1)!.variabel).toBe(1_000_000);
      expect(s1.modal.find((m) => m.kode === "3-120")!.saldo).toBe(8_000_000);
      expect(s1.peralatan.at(-1)!.nilaiBuku - s0.peralatan.at(-1)!.nilaiBuku).toBe(-2_000_000);
    } finally {
      await db.jurnal.deleteMany({ where: { no: { in: nomor } } });
    }
  });

  it("jumlah pengajuan per jenis di grafik antrean Owner = kartu Menunggu persetujuan", async () => {
    const d = await dataDashboard("2026-12");
    expect(d.antreOwner.reduce((s, a) => s + a.jumlah, 0)).toBe(d.menunggu.total);
    expect(d.menunggu.total).toBeGreaterThan(0);
  });
});
