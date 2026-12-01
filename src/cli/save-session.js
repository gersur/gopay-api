'use strict';

/**
 * Simpan sesi yang sudah jadi — dipakai kalau login OTP lewat CLI sedang
 * bermasalah, atau saat rate limit GoID aktif.
 *
 * Ambil token dari browser: login ke https://portal.gofoodmerchant.co.id dengan
 * DevTools terbuka (Network), cari POST /goid/token, lalu salin dari response:
 *   { "access_token": "...", "refresh_token": "..." }
 *
 * Pakai:
 *   node save-session.js <access_token> [refresh_token]
 */

const session = require('../services/session.service');
const config = require('../config');

async function main() {
  const [accessToken, refreshToken] = process.argv.slice(2);

  if (!accessToken) {
    console.error('Pakai: node save-session.js <access_token> [refresh_token]');
    process.exitCode = 1;
    return;
  }

  session.create({
    access_token: accessToken,
    refresh_token: refreshToken || null,
    expires_in: 3600,
  });

  if (refreshToken) {
    const refreshed = await session.refresh();
    console.log(
      refreshed
        ? 'Sesi tersimpan dan refresh token berlaku — sesi akan diperpanjang otomatis.'
        : 'Sesi tersimpan, tetapi refresh gagal. Periksa refresh token-nya.'
    );
  } else {
    console.log('Sesi tersimpan tanpa refresh token — akan kedaluwarsa sekitar 1 jam.');
  }

  console.log(`File: ${config.sessionFile}`);
}

main().catch((err) => {
  console.error(`Gagal menyimpan sesi: ${err.message}`);
  process.exitCode = 1;
});
