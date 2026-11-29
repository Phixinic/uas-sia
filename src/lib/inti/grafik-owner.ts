/*
 * Hitungan grafik dashboard Owner (logika murni, tanpa DB). Bahan utamanya baris mutasi jurnal yang sudah dikelompokkan
 * per periode, akun, sumber, dan status; hanya status DISETUJUI yang dihitung, jadi draf, diajukan, dan ditolak tidak
 * pernah ikut walau barisnya terkirim. Semua angka sama dengan Buku Besar dan Neraca Saldo tahap "setelah penyesuaian".
 */
import { AKUN } from "@/lib/inti/akun";
import { tambahBulan } from "@/lib/inti/tanggal";

/** Jumlah debit dan kredit satu akun di satu periode untuk satu sumber jurnal dan satu status. */
export type BarisMutasi = { periode: string; akun: string; sumber: string | null; status: string; debit: number; kredit: number };
export type InfoAkun = { kode: string; nama: string; tipe: string };

/** Panjang deret bulanan grafik: 12 bulan sampai periode terpilih. */
export const PANJANG_DERET = 12;

/**
 * Bulan yang ditampilkan grafik: 12 bulan sampai `sampai`, tetapi tidak dimulai sebelum bulan pertama yang punya jurnal
 * DISETUJUI (supaya awal data tidak diisi bulan kosong sebelum usaha berjalan). Kosong bila belum ada jurnal sampai `sampai`.
 */
export function deretBulan(sampai: string, pertama: string | null): string[] {
  if (!pertama || pertama > sampai) return [];
  let awal = tambahBulan(sampai, -(PANJANG_DERET - 1));
  if (awal < pertama) awal = pertama;
  const hasil: string[] = [];
  for (let p = awal; p <= sampai; p = tambahBulan(p, 1)) hasil.push(p);
  return hasil;
}

/** Akun biaya variabel di jurnal Gaji Bulanan: upah event karyawan inhouse dan bonus. Sisanya gaji tetap (biaya tetap). */
export const AKUN_VARIABEL_GAJI: readonly string[] = [AKUN.BIAYA_UPAH_EVENT, AKUN.BIAYA_BONUS];

export type TitikKas = { periode: string; masuk: number; keluar: number; saldo: number };
export type TitikBiayaSdm = { periode: string; tetap: number; variabel: number };
export type PotonganBeban = { kode: string; nama: string; jumlah: number };
export type PotonganModal = { kode: string; nama: string; label: string; saldo: number };
export type TitikPeralatan = { periode: string; perolehan: number; akumulasi: number; nilaiBuku: number };

export type GrafikKeuangan = {
  bulan: string[];
  kas: TitikKas[];
  biayaSdm: TitikBiayaSdm[];
  /** Beban per akun selama deret bulan, urut dari yang terbesar; akun bersaldo 0 dibuang. */
  beban: PotonganBeban[];
  totalBeban: number;
  /** Saldo akun modal sampai periode terpilih (kumulatif sejak awal), urut Pemilik, Investor, Hibah. */
  modal: PotonganModal[];
  totalModal: number;
  peralatan: TitikPeralatan[];
};

const LABEL_MODAL: [string, string][] = [
  [AKUN.MODAL, "Pemilik"],
  [AKUN.MODAL_INVESTOR, "Investor"],
  [AKUN.MODAL_HIBAH, "Hibah"],
];

/**
 * Semua deret grafik keuangan Owner sampai periode `sampai`.
 * - Kas (1-110): masuk = debit, keluar = kredit per bulan (sama dengan kolom Buku Besar Kas), saldo = saldo akhir bulan.
 * - Biaya SDM: tetap = gaji tetap inhouse (baris beban jurnal Gaji Bulanan selain upah event dan bonus); variabel = fee
 *   crew event (baris beban jurnal fee event) ditambah upah event karyawan (6-240) dan bonus (6-250).
 * - Beban per akun: mutasi bersih (debit - kredit) semua akun bertipe BEBAN selama deret bulan.
 * - Modal: saldo kredit 3-110, 3-120, 3-130 sampai `sampai`.
 * - Peralatan: harga perolehan = saldo akun aset peralatan, akumulasi = saldo akun akumulasi penyusutan, nilai buku =
 *   selisihnya, semuanya saldo akhir bulan.
 */
export function hitungGrafikKeuangan(input: {
  baris: readonly BarisMutasi[];
  akun: readonly InfoAkun[];
  sampai: string;
  akunAsetPeralatan: readonly string[];
  akunAkumulasi: readonly string[];
}): GrafikKeuangan {
  const sah = input.baris.filter((b) => b.status === "DISETUJUI" && b.periode <= input.sampai);
  const pertama = sah.reduce<string | null>((m, b) => (b.debit || b.kredit) && (!m || b.periode < m) ? b.periode : m, null);
  const bulan = deretBulan(input.sampai, pertama);
  const tipe = new Map(input.akun.map((a) => [a.kode, a.tipe]));
  const nama = new Map(input.akun.map((a) => [a.kode, a.nama]));
  const asetAlat = new Set(input.akunAsetPeralatan);
  const akum = new Set(input.akunAkumulasi);
  const awal = bulan[0];

  // Saldo pembuka sebelum bulan pertama deret, lalu mutasi per bulan.
  const kasAwal = { d: 0, k: 0 };
  const alatAwal = { perolehan: 0, akumulasi: 0 };
  const perBulan = new Map(bulan.map((p) => [p, { masuk: 0, keluar: 0, tetap: 0, variabel: 0, perolehan: 0, akumulasi: 0 }]));
  const beban = new Map<string, number>();
  const modal = new Map<string, number>();

  for (const b of sah) {
    const net = (b.debit || 0) - (b.kredit || 0);
    if (LABEL_MODAL.some(([k]) => k === b.akun)) modal.set(b.akun, (modal.get(b.akun) ?? 0) - net);
    const m = perBulan.get(b.periode);
    if (!m) {
      // Kas dan peralatan butuh saldo kumulatif, jadi mutasi sebelum bulan pertama deret menjadi saldo pembuka.
      if (awal && b.periode < awal) {
        if (b.akun === AKUN.KAS) {
          kasAwal.d += b.debit || 0;
          kasAwal.k += b.kredit || 0;
        }
        if (asetAlat.has(b.akun)) alatAwal.perolehan += net;
        if (akum.has(b.akun)) alatAwal.akumulasi -= net;
      }
      continue;
    }
    if (b.akun === AKUN.KAS) {
      m.masuk += b.debit || 0;
      m.keluar += b.kredit || 0;
    }
    if (asetAlat.has(b.akun)) m.perolehan += net;
    if (akum.has(b.akun)) m.akumulasi -= net;
    if (tipe.get(b.akun) === "BEBAN") {
      beban.set(b.akun, (beban.get(b.akun) ?? 0) + net);
      if (b.sumber === "PENGGAJIAN") {
        if (AKUN_VARIABEL_GAJI.includes(b.akun)) m.variabel += net;
        else m.tetap += net;
      } else if (b.sumber === "FEE_EVENT") m.variabel += net;
    }
  }

  let saldoKas = kasAwal.d - kasAwal.k;
  let perolehan = alatAwal.perolehan;
  let akumulasi = alatAwal.akumulasi;
  const kas: TitikKas[] = [];
  const biayaSdm: TitikBiayaSdm[] = [];
  const peralatan: TitikPeralatan[] = [];
  for (const p of bulan) {
    const m = perBulan.get(p)!;
    saldoKas += m.masuk - m.keluar;
    perolehan += m.perolehan;
    akumulasi += m.akumulasi;
    kas.push({ periode: p, masuk: m.masuk, keluar: m.keluar, saldo: saldoKas });
    biayaSdm.push({ periode: p, tetap: m.tetap, variabel: m.variabel });
    peralatan.push({ periode: p, perolehan, akumulasi, nilaiBuku: perolehan - akumulasi });
  }

  const daftarBeban = [...beban.entries()]
    .filter(([, n]) => n !== 0)
    .map(([kode, jumlah]) => ({ kode, nama: nama.get(kode) ?? kode, jumlah }))
    .sort((a, b) => b.jumlah - a.jumlah || a.kode.localeCompare(b.kode));
  const daftarModal = LABEL_MODAL.map(([kode, label]) => ({ kode, nama: nama.get(kode) ?? label, label, saldo: modal.get(kode) ?? 0 }));

  return {
    bulan,
    kas,
    biayaSdm,
    beban: daftarBeban,
    totalBeban: daftarBeban.reduce((s, b) => s + b.jumlah, 0),
    modal: daftarModal,
    totalModal: daftarModal.reduce((s, m) => s + m.saldo, 0),
    peralatan,
  };
}

/**
 * Potongan donat: paling banyak `batas` potongan; sisanya dilipat ke "Lainnya" (beserta daftar anggotanya) supaya
 * warna tidak lebih dari enam. Potongan bernilai 0 atau negatif tidak bisa digambar, jadi tetap hanya di tabel.
 */
export function lipatPotongan<T extends { kode: string; nama: string; jumlah: number }>(daftar: readonly T[], batas = 6) {
  const positif = daftar.filter((d) => d.jumlah > 0).sort((a, b) => b.jumlah - a.jumlah || a.kode.localeCompare(b.kode));
  if (positif.length <= batas) return positif.map((d) => ({ kode: d.kode, nama: d.nama, jumlah: d.jumlah, anggota: [] as string[] }));
  const atas = positif.slice(0, batas - 1);
  const sisa = positif.slice(batas - 1);
  return [
    ...atas.map((d) => ({ kode: d.kode, nama: d.nama, jumlah: d.jumlah, anggota: [] as string[] })),
    { kode: "lainnya", nama: "Lainnya", jumlah: sisa.reduce((s, d) => s + d.jumlah, 0), anggota: sisa.map((d) => `${d.kode} ${d.nama}`) },
  ];
}

/** Biaya satu event dalam deret bulan: fee crew freelance (jurnal fee event) dan upah event karyawan inhouse (Gaji Bulanan). */
export type BiayaEvent = { kode: string; nama: string; freelance: number; inhouse: number; total: number };

/** Gabungkan biaya per event lalu ambil `batas` event terbesar (seri total sama: kode terkecil dulu). */
export function biayaEventTerbesar(
  bagian: readonly { kode: string; nama: string; freelance?: number; inhouse?: number }[],
  batas = 8,
): { daftar: BiayaEvent[]; jumlahEvent: number; total: number } {
  const per = new Map<string, BiayaEvent>();
  for (const b of bagian) {
    const e = per.get(b.kode) ?? { kode: b.kode, nama: b.nama, freelance: 0, inhouse: 0, total: 0 };
    e.freelance += b.freelance ?? 0;
    e.inhouse += b.inhouse ?? 0;
    e.total = e.freelance + e.inhouse;
    per.set(b.kode, e);
  }
  const semua = [...per.values()].filter((e) => e.total !== 0).sort((a, b) => b.total - a.total || a.kode.localeCompare(b.kode));
  return { daftar: semua.slice(0, batas), jumlahEvent: semua.length, total: semua.reduce((s, e) => s + e.total, 0) };
}

/** Event untuk Gantt: tanggal "YYYY-MM-DD". */
export type EventGantt = { kode: string; nama: string; mulai: string; selesai: string; status: string };

/** Rentang Gantt: awal bulan sebelum periode sampai akhir bulan sesudahnya. */
export function rentangGantt(periode: string): { dari: string; sampai: string; bulan: string[] } {
  const dari = tambahBulan(periode, -1);
  const akhir = tambahBulan(periode, 1);
  const [y, m] = akhir.split("-").map(Number);
  const hari = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { dari: `${dari}-01`, sampai: `${akhir}-${String(hari).padStart(2, "0")}`, bulan: [dari, periode, akhir] };
}

/** Jumlah hari dari `a` ke `b` (tanggal "YYYY-MM-DD"), b - a. */
export const selisihHari = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
