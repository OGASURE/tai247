const express = require('express');
const crypto = require('crypto');
const { resolveQRCode, getQRCodeByCodeOrAlias } = require('../services/qrEngine/qrRegistry');

const router = express.Router();

function hashPassword(password, salt) {
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
}

function passwordForm(code, error = '') {
  return `<!doctype html>
<html>
<head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Protected QR</title></head>
<body style="font-family:Arial;padding:30px;max-width:480px;margin:auto">
<h2>Protected QR</h2>
<p>This QR requires a password.</p>
${error ? `<p style="color:red">${error}</p>` : ''}
<form method="GET" action="/q/${code}">
<input name="p" type="password" placeholder="Enter password" style="width:100%;padding:12px;font-size:16px">
<button style="margin-top:12px;padding:12px 18px;font-size:16px">Open QR</button>
</form>
</body>
</html>`;
}

router.get('/:code', async (req, res) => {
  try {
    const code = req.params.code;
    const qr = await getQRCodeByCodeOrAlias(code);

    if (!qr) return res.status(404).send('QR code not found.');

    const access = qr.metadata?.accessControl || {};
    if (access.passwordProtected) {
      const supplied = String(req.query.p || '');
      if (!supplied) return res.status(200).send(passwordForm(code));

      const ok = hashPassword(supplied, access.passwordSalt || '') === access.passwordHash;
      if (!ok) return res.status(403).send(passwordForm(code, 'Invalid password.'));
    }

    const result = await resolveQRCode({ code, req });

    if (!result.found) return res.status(404).send('QR code not found.');
    if (result.status === 'expired') return res.status(410).send('This QR code has expired.');
    if (result.status === 'invalid_destination') return res.status(400).send('This QR code has an invalid or unsafe destination.');
    if (result.status !== 'active') return res.status(403).send(`This QR code is ${result.status}.`);

    return res.redirect(result.redirectUrl);
  } catch (error) {
    req.log?.error?.({ error: error.message }, 'QR redirect failed');
    return res.status(500).send('QR redirect failed.');
  }
});

module.exports = router;
