/*
 * Uji E2E dashboard dan menu: Dashboard tampil sebagai tautan teratas tanpa grup "Ringkasan" untuk semua peran staf;
 * grafik hanya ada di dashboard Owner, angkanya sama dengan kartu ringkasan (saldo kas, menunggu persetujuan), nilai bisa
 * dibaca lewat keyboard, baris antrean dan event bisa diklik, dan halaman tidak meluap di 1440 maupun 390.
 * Potret di artefak-uji/potret/dashboard-owner-*.png. Hanya membaca data, jadi aman dijalankan di antara spec lain.
 */
import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

const BASE = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3200}`;
const POTRET = path.resolve(__dirname, "../../artefak-uji/potret");
const galatKonsol: string[] = [];
type Sesi = { ctx: BrowserContext; page: Page };
const sesi: Record<string, Sesi> = {};

async function bukaSesi(browser: Browser, nama: string, sandi: string): Promise<Sesi> {
  const ctx = await browser.newContext({ baseURL: BASE, locale: "id-ID", timezoneId: "Asia/Jakarta", viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => galatKonsol.push(`[${nama}] pageerror ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) galatKonsol.push(`[${nama}] ${page.url()} ${m.text().slice(0, 200)}`);
  });
  await page.goto("/masuk");
  await page.getByLabel("Nama pengguna").fill(nama);
  await page.getByLabel("Kata sandi").fill(sandi);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/masuk"));
  return { ctx, page };
}

const angkaDari = (t: string) => Number(t.replace(/[^\d-]/g, ""));
const menu = (p: Page) => p.getByRole("navigation", { name: "Menu utama" }).first();
const grafik = (p: Page, judul: string) => p.getByRole("region", { name: judul, exact: true });

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  sesi.admin = await bukaSesi(browser, "admin", "admin123");
  sesi.hrd = await bukaSesi(browser, "hrd", "hrd12345");
  sesi.owner = await bukaSesi(browser, "owner", "owner123");
});

test.afterAll(async () => {
  for (const s of Object.values(sesi)) await s.ctx.close();
  expect(galatKonsol, "galat konsol").toEqual([]);
});

test("menu: Dashboard tautan teratas tanpa judul grup Ringkasan, tidak terbaca ganda", async () => {
  for (const u of ["admin", "hrd", "owner"]) {
    const p = sesi[u].page;
    await p.goto("/");
    const nav = menu(p);
    await expect(nav.getByRole("link").first(), u).toHaveText(/^Dashboard$/);
    await expect(nav.getByRole("link", { name: "Dashboard" }), u).toHaveCount(1);
    await expect(nav.getByText(/Ringkasan/i), u).toHaveCount(0);
    await expect(nav.getByRole("button", { name: /Ringkasan/i }), u).toHaveCount(0);
    // Dashboard bukan anggota grup mana pun, jadi tidak ada tombol grup sebelum tautannya.
    const urutan = await nav.locator("a, button").evaluateAll((el) => el.map((e) => e.tagName));
    expect(urutan[0], u).toBe("A");
  }
});

test("grafik hanya untuk Owner: dashboard Admin dan HRD tanpa bagian grafik", async () => {
  for (const u of ["admin", "hrd"]) {
    const p = sesi[u].page;
    await p.goto("/");
    await expect(p.getByRole("heading", { name: "Perlu tindakan" }), u).toBeVisible();
    await expect(p.getByRole("heading", { name: "Grafik keuangan" }), u).toHaveCount(0);
    await expect(p.locator("[role=group][aria-label*='per bulan']"), u).toHaveCount(0);
    await expect(grafik(p, "Saldo kas akhir bulan"), u).toHaveCount(0);
  }
});

test("Owner: semua grafik tampil dengan judul, angka saldo kas = kartu Saldo kas, antrean = kartu Menunggu persetujuan", async () => {
  const p = sesi.owner.page;
  await p.goto("/?bulan=11&tahun=2026");
  await expect(p.getByRole("heading", { name: "Grafik keuangan" })).toBeVisible();
  const judul = ["Saldo kas akhir bulan", "Kas masuk dan kas keluar", "Biaya SDM: tetap dan variabel", "Komposisi beban", "Menunggu keputusan Owner", "Sumber modal", "Jadwal event", "Biaya event terbesar", "Nilai peralatan"];
  for (const j of judul) await expect(grafik(p, j), j).toBeVisible();
  // Urutan: kartu angka dan Perlu tindakan di atas grafik, Jurnal terbaru di bawahnya.
  const y = async (nama: string) => (await p.getByRole("heading", { name: nama, exact: true }).boundingBox())!.y;
  expect(await y("Perlu tindakan")).toBeLessThan(await y("Grafik keuangan"));
  expect(await y("Grafik keuangan")).toBeLessThan(await y("Jurnal terbaru"));

  const kartuKas = p.locator(".kartu", { hasText: "Menurut buku besar sampai akhir November 2026" });
  const saldoKartu = angkaDari(await kartuKas.locator(".angka").innerText());
  const kas = grafik(p, "Saldo kas akhir bulan");
  await kas.getByText("Lihat tabel").click();
  const barisAkhir = kas.getByRole("table", { name: "Tabel saldo kas akhir bulan" }).locator("tbody tr").last();
  await expect(barisAkhir).toContainText("November 2026");
  expect(angkaDari(await barisAkhir.locator("td").last().innerText())).toBe(saldoKartu);

  const menunggu = angkaDari(await p.locator(".kartu", { hasText: /^Menunggu persetujuan/ }).locator(".angka").innerText());
  const antre = grafik(p, "Menunggu keputusan Owner").getByRole("link");
  let jumlah = 0;
  for (const t of await antre.allInnerTexts()) jumlah += Number(t.match(/(\d+) pengajuan/)?.[1] ?? 0);
  expect(jumlah).toBe(menunggu);
});

test("Owner: nilai grafik bulanan terbaca lewat keyboard (fokus lalu panah kiri)", async () => {
  const p = sesi.owner.page;
  await p.goto("/?bulan=11&tahun=2026");
  // <details> juga ber-role group, jadi kotak grafik dicari lewat namanya.
  const kotak = grafik(p, "Kas masuk dan kas keluar").getByRole("group", { name: /^Kas masuk dan kas keluar per bulan/ });
  await kotak.focus();
  const umum = grafik(p, "Kas masuk dan kas keluar").locator("[aria-live=polite]");
  await expect(umum).toContainText(/^November 2026: Kas masuk Rp[\d.]+, Kas keluar Rp[\d.]+$/);
  await p.keyboard.press("ArrowLeft");
  await expect(umum).toContainText(/^Oktober 2026:/);
  await expect(grafik(p, "Kas masuk dan kas keluar").locator(".pointer-events-none", { hasText: "Oktober 2026" })).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(umum).toHaveText("");
});

test("Owner: baris antrean dan event di Gantt membuka halamannya", async () => {
  const p = sesi.owner.page;
  await p.goto("/?bulan=11&tahun=2026");
  const gantt = grafik(p, "Jadwal event").getByRole("link");
  await expect(gantt.first()).toBeVisible();
  const href = await gantt.first().getAttribute("href");
  expect(href).toMatch(/^\/fee-event\/event\?lihat=EVT-\d{4}-\d{4}$/);
  await gantt.first().click();
  await expect(p).toHaveURL(new RegExp(`${href!.replace("?", "\\?")}$`));

  await p.goto("/?bulan=11&tahun=2026");
  await expect(grafik(p, "Menunggu keputusan Owner")).toBeVisible();
  const baris = grafik(p, "Menunggu keputusan Owner").getByRole("link");
  if (await baris.count()) {
    const tujuan = await baris.first().getAttribute("href");
    await baris.first().click();
    await expect(p).toHaveURL(new RegExp(tujuan!.split("?")[0]));
  }
});

test("Owner: periode tanpa jurnal menampilkan keadaan kosong, potret 1440 dan 390 tanpa luapan", async () => {
  const p = sesi.owner.page;
  await p.goto("/?bulan=1&tahun=2020");
  await expect(grafik(p, "Saldo kas akhir bulan")).toContainText("Belum ada jurnal yang disetujui sampai Januari 2020.");
  await expect(grafik(p, "Jadwal event")).toContainText("Tidak ada event Desember 2019 sampai Februari 2020.");

  fs.mkdirSync(POTRET, { recursive: true });
  for (const q of ["bulan=11&tahun=2026", "bulan=1&tahun=2020"]) {
    await p.goto(`/?${q}`);
    for (const lebar of [1440, 390]) {
      await p.setViewportSize({ width: lebar, height: lebar === 390 ? 844 : 900 });
      await p.waitForLoadState("networkidle");
      await p.waitForTimeout(400);
      expect(await p.evaluate(() => document.documentElement.scrollWidth), `${q} di ${lebar}`).toBeLessThanOrEqual(lebar);
      // Tidak ada teks grafik yang terpotong: kartu grafik tidak lebih lebar dari layar.
      const lebarKartu = await p.locator("section[aria-labelledby$='-judul'].kartu").evaluateAll((el) => Math.max(...el.map((e) => e.getBoundingClientRect().right)));
      expect(lebarKartu, `${q} kartu grafik di ${lebar}`).toBeLessThanOrEqual(lebar);
      await p.screenshot({ path: `${POTRET}/dashboard-owner-${q.replace(/\D+/g, "-")}-${lebar}.png`, fullPage: true });
    }
  }
  await p.setViewportSize({ width: 1440, height: 900 });
});
