const express = require('express');
const router = express.Router();
const { resolveQRCode } = require('../services/qrEngine/qrRegistry');

router.get('/:code', async (req, res) => {
  try {
    const result = await resolveQRCode({ code: req.params.code, req });

    if (!result.found) {
      return res.status(404).send('QR code not found.');
    }

    if (result.status === 'expired') {
      return res.status(410).send('This QR code has expired. Contact the owner to renew it.');
    }

    if (result.status === 'invalid_destination') {
      return res.status(400).send('This QR code has an invalid or unsafe destination.');
    }

    if (result.status !== 'active') {
      return res.status(403).send(`This QR code is ${result.status}.`);
    }

    return res.redirect(302, result.redirectUrl);
  } catch (error) {
    return res.status(500).send('QR redirect failed.');
  }
});

module.exports = router;
