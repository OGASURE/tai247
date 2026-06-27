const sharp = require('sharp');
const fs = require('fs');

const out = 'public/branding/menus/business.png';

const svg = `
<svg width="1200" height="1600" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="1600" fill="#07111f"/>
  <rect x="50" y="50" width="1100" height="1500" rx="45" fill="#0f172a" stroke="#d4af37" stroke-width="4"/>

  <text x="600" y="145" text-anchor="middle" font-family="Arial" font-size="58" font-weight="900" fill="#ffffff">🏢 My Business</text>
  <text x="600" y="205" text-anchor="middle" font-family="Arial" font-size="30" fill="#cbd5e1">Create your free business profile</text>
  <text x="600" y="255" text-anchor="middle" font-family="Arial" font-size="28" fill="#5eead4">Get free vCard + Welcome Pack</text>

  <rect x="110" y="330" width="980" height="115" rx="25" fill="#102a43"/>
  <text x="155" y="402" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">A</text>
  <text x="235" y="402" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Set Business Name</text>

  <rect x="110" y="475" width="980" height="115" rx="25" fill="#102a43"/>
  <text x="155" y="547" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">B</text>
  <text x="235" y="547" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Set Phone Number</text>

  <rect x="110" y="620" width="980" height="115" rx="25" fill="#102a43"/>
  <text x="155" y="692" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">C</text>
  <text x="235" y="692" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Set Business Address</text>

  <rect x="110" y="765" width="980" height="115" rx="25" fill="#102a43"/>
  <text x="155" y="837" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">D</text>
  <text x="235" y="837" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Set Business Type</text>

  <rect x="110" y="910" width="980" height="115" rx="25" fill="#102a43"/>
  <text x="155" y="982" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">E</text>
  <text x="235" y="982" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Set Website / Social Link</text>

  <rect x="110" y="1055" width="980" height="115" rx="25" fill="#102a43"/>
  <text x="155" y="1127" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">F</text>
  <text x="235" y="1127" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Add Business Note</text>

  <rect x="110" y="1200" width="980" height="115" rx="25" fill="#064e3b"/>
  <text x="155" y="1272" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">G</text>
  <text x="235" y="1272" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Show Business Profile</text>

  <rect x="110" y="1345" width="980" height="115" rx="25" fill="#422006"/>
  <text x="155" y="1417" font-family="Arial" font-size="42" font-weight="900" fill="#d4af37">H</text>
  <text x="235" y="1417" font-family="Arial" font-size="38" font-weight="800" fill="#ffffff">Generate Free Card</text>

  <text x="600" y="1515" text-anchor="middle" font-family="Arial" font-size="27" fill="#cbd5e1">Reply A-H  •  Send TAITAI anytime for main menu</text>
</svg>
`;

sharp(Buffer.from(svg)).png().toFile(out).then(() => {
  console.log('created', out);
});
