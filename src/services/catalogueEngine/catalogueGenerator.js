const React = require('react');
const { pdf, Document, Page, Text, View, StyleSheet } = require('@react-pdf/renderer');
const { saveArtifact } = require('../artifactService');

const styles = StyleSheet.create({
  page: {
    padding: 36,
    backgroundColor: '#ffffff',
    fontFamily: 'Helvetica'
  },
  cover: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    padding: 36
  },
  coverTitle: {
    fontSize: 34,
    color: '#ffffff',
    fontWeight: 800,
    textAlign: 'center',
    marginBottom: 12
  },
  coverGold: {
    fontSize: 24,
    color: '#d4af37',
    textAlign: 'center',
    marginBottom: 20
  },
  coverSub: {
    fontSize: 14,
    color: '#e2e8f0',
    textAlign: 'center',
    lineHeight: 1.5
  },
  h1: {
    fontSize: 24,
    color: '#0f172a',
    fontWeight: 800,
    marginBottom: 12
  },
  h2: {
    fontSize: 17,
    color: '#0f766e',
    fontWeight: 800,
    marginTop: 14,
    marginBottom: 6
  },
  p: {
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 1.45,
    marginBottom: 8
  },
  box: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10
  },
  footer: {
    position: 'absolute',
    left: 36,
    right: 36,
    bottom: 22,
    fontSize: 9,
    color: '#64748b',
    textAlign: 'center'
  },
  cta: {
    marginTop: 18,
    padding: 16,
    backgroundColor: '#ecfdf5',
    borderRadius: 12
  },
  ctaText: {
    fontSize: 18,
    color: '#0f766e',
    fontWeight: 800,
    textAlign: 'center'
  },
  phone: {
    fontSize: 16,
    color: '#0f172a',
    textAlign: 'center',
    marginTop: 8
  }
});

function Footer() {
  return React.createElement(Text, { style: styles.footer }, 'TAI247 · Send TAITAI on WhatsApp +234 912 693 9402');
}

function ServiceBox({ title, body }) {
  return React.createElement(View, { style: styles.box }, [
    React.createElement(Text, { key: 't', style: styles.h2 }, title),
    React.createElement(Text, { key: 'b', style: styles.p }, body)
  ]);
}

function CatalogueDocument({ identity = {} }) {
  const businessName = identity.businessName || 'Your Business';

  return React.createElement(Document, null, [
    React.createElement(Page, { key: 'cover', size: 'A4', style: styles.cover }, [
      React.createElement(Text, { key: 'title', style: styles.coverTitle }, 'Welcome to TAI247'),
      React.createElement(Text, { key: 'gold', style: styles.coverGold }, 'One AI. Unlimited Business.'),
      React.createElement(Text, { key: 'sub', style: styles.coverSub },
        `Hello ${businessName}. This starter catalogue shows what you can do with TAITAI as your AI business assistant on WhatsApp.`
      ),
      React.createElement(View, { key: 'cta', style: styles.cta }, [
        React.createElement(Text, { key: 'ct', style: styles.ctaText }, 'Send TAITAI on WhatsApp'),
        React.createElement(Text, { key: 'ph', style: styles.phone }, '+234 912 693 9402')
      ])
    ]),

    React.createElement(Page, { key: 'services', size: 'A4', style: styles.page }, [
      React.createElement(Text, { key: 'h', style: styles.h1 }, 'What TAITAI Can Do For You'),

      React.createElement(ServiceBox, {
        key: 'ledger',
        title: 'AI Ledger',
        body: 'Record sales, expenses, reports, receipts and business history naturally on WhatsApp.'
      }),
      React.createElement(ServiceBox, {
        key: 'receipt',
        title: 'Receipts & Invoices',
        body: 'Generate branded receipts, invoices and quotations for your customers in seconds.'
      }),
      React.createElement(ServiceBox, {
        key: 'identity',
        title: 'Business Identity',
        body: 'Save your business name, phone, address, logo, colours and brand profile once, then reuse everywhere.'
      }),
      React.createElement(ServiceBox, {
        key: 'design',
        title: 'Design Suite',
        body: 'Create business cards, flyers, posters, price lists, catalogues and social media designs.'
      }),
      React.createElement(ServiceBox, {
        key: 'cv',
        title: 'CV & Career Tools',
        body: 'Create professional CVs, cover letters, LinkedIn profiles and career documents.'
      }),
      React.createElement(ServiceBox, {
        key: 'growth',
        title: 'Growth Engine',
        body: 'Promote your business, generate campaigns, collect referrals and discover opportunities.'
      }),

      React.createElement(View, { key: 'cta2', style: styles.cta }, [
        React.createElement(Text, { key: 'ct2', style: styles.ctaText }, 'Need anything? Send TAITAI'),
        React.createElement(Text, { key: 'ph2', style: styles.phone }, '+234 912 693 9402')
      ]),
      React.createElement(Footer, { key: 'footer' })
    ])
  ]);
}

async function streamToBuffer(stream) {
  if (Buffer.isBuffer(stream)) return stream;

  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

async function generateTaiCataloguePDF(identity = {}) {
  const output = await pdf(React.createElement(CatalogueDocument, { identity })).toBuffer();
  const buffer = await streamToBuffer(output);

  return saveArtifact({
    buffer,
    agent: 'catalogue',
    type: 'pdf',
    ext: 'pdf'
  });
}

module.exports = {
  generateTaiCataloguePDF
};
