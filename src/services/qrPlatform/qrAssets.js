const fs = require('fs');
const path = require('path');

const {
  getSettings
} = require('./platformSettings');

async function saveQrPng({
  buffer,
  code='qr'
}) {

  if (!buffer) {
    return null;
  }

  const settings =
    await getSettings();

  const dir =
    path.join(
      process.cwd(),
      'public',
      'qrcodes'
    );

  fs.mkdirSync(
    dir,
    { recursive:true }
  );

  const safeCode =
    String(code)
      .replace(
        /[^a-zA-Z0-9_-]/g,
        ''
      );

  const filename =
    `${safeCode}-${Date.now()}.png`;

  const filepath =
    path.join(
      dir,
      filename
    );

  fs.writeFileSync(
    filepath,
    buffer
  );

  return {

    filename,

    filepath,

    url:
      settings.assetBaseUrl.replace(/\/$/,'') +
      '/qrcodes/' +
      filename
  };
}

module.exports = {
  saveQrPng
};
