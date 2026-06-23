const React = require('react');
const { pdf, Document, Page, Text, View, StyleSheet } = require('@react-pdf/renderer');
const { createClient } = require('@supabase/supabase-js');
const { randomUUID } = require('crypto');
const config = require('../config/env');
const pino = require('pino');

const logger = pino({ level: config.LOG_LEVEL || 'info' });

// =====================================================
// SUPABASE CLIENT (self-contained, no external dependency)
// =====================================================
const supabase = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

// =====================================================
// PDF STYLES
// =====================================================
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: 'Helvetica',
    fontSize: 11,
    lineHeight: 1.5,
  },
  header: {
    marginBottom: 20,
    borderBottom: '1px solid #333',
    paddingBottom: 10,
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  contactLine: {
    fontSize: 10,
    color: '#555',
    marginBottom: 2,
  },
  section: {
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 8,
    backgroundColor: '#f0f0f0',
    padding: 4,
  },
  jobTitle: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  jobCompany: {
    fontSize: 10,
    fontStyle: 'italic',
    marginBottom: 2,
  },
  jobDate: {
    fontSize: 10,
    color: '#666',
    marginBottom: 4,
  },
  achievement: {
    fontSize: 10,
    marginLeft: 15,
    marginBottom: 2,
  },
  watermark: {
    position: 'absolute',
    top: '45%',
    left: '10%',
    fontSize: 45,
    color: 'rgba(150, 150, 150, 0.4)',
    transform: 'rotate(-45deg)',
  },
  note: {
    position: 'absolute',
    bottom: 30,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 8,
    color: '#999',
  },
});

// =====================================================
// CV DOCUMENT COMPONENTS - REAL TEMPLATE LAYOUTS
// =====================================================

function Watermark({ showWatermark, watermarkText }) {
  if (!showWatermark) return null;

  return React.createElement(React.Fragment, null,
    React.createElement(Text, { style: [styles.watermark, { top: '22%', left: '5%' }], fixed: true }, watermarkText),
    React.createElement(Text, { style: [styles.watermark, { top: '48%', left: '2%' }], fixed: true }, 'UNPAID COPY'),
    React.createElement(Text, { style: [styles.watermark, { top: '72%', left: '8%' }], fixed: true }, 'PAY TO REMOVE WATERMARK'),
    React.createElement(Text, { style: styles.note, fixed: true }, 'TAI247 Preview Copy - Payment required for clean professional copy')
  );
}

function ContactBlock({ cvData, dark = false }) {
  const color = dark ? '#fff' : '#555';
  return React.createElement(View, null,
    cvData.phone ? React.createElement(Text, { style: [styles.contactLine, { color }] }, `Phone: ${cvData.phone}`) : null,
    cvData.email ? React.createElement(Text, { style: [styles.contactLine, { color }] }, `Email: ${cvData.email}`) : null,
    cvData.location ? React.createElement(Text, { style: [styles.contactLine, { color }] }, `Location: ${cvData.location}`) : null
  );
}

function Section({ title, children, variant = 'basic' }) {
  const executive = variant === 'executive';
  const premium = variant === 'premium';

  return React.createElement(View, { style: styles.section },
    React.createElement(Text, {
      style: [
        styles.sectionTitle,
        premium ? { backgroundColor: '#e8e8e8', borderLeft: '4px solid #444' } : {},
        executive ? { backgroundColor: '#222', color: '#fff', letterSpacing: 1 } : {}
      ]
    }, title),
    children
  );
}

function ExperienceList({ cvData }) {
  return cvData.work_experience && cvData.work_experience.length > 0 ? React.createElement(Section, { title: 'Work Experience', variant: 'basic' },
    cvData.work_experience.map((job, idx) => React.createElement(View, { key: idx, style: { marginBottom: 10 } },
      React.createElement(Text, { style: styles.jobTitle }, job.role || ''),
      React.createElement(Text, { style: styles.jobCompany }, job.company || ''),
      React.createElement(Text, { style: styles.jobDate }, job.years || ''),
      job.achievements && job.achievements.map((ach, aidx) => React.createElement(Text, { key: aidx, style: styles.achievement }, `• ${ach}`))
    ))
  ) : null;
}

function BasicCleanTemplate({ cvData, showWatermark, watermarkText }) {
  return React.createElement(Document, null,
    React.createElement(Page, { size: 'A4', style: styles.page },
      React.createElement(Watermark, { showWatermark, watermarkText }),
      React.createElement(View, { style: styles.header },
        React.createElement(Text, { style: styles.name }, cvData.name || 'Your Name'),
        React.createElement(ContactBlock, { cvData })
      ),
      cvData.professional_summary ? React.createElement(Section, { title: 'Professional Summary' }, React.createElement(Text, null, cvData.professional_summary)) : null,
      React.createElement(ExperienceList, { cvData }),
      cvData.skills?.length ? React.createElement(Section, { title: 'Skills' }, React.createElement(Text, null, cvData.skills.join('  •  '))) : null,
      cvData.education?.length ? React.createElement(Section, { title: 'Education' },
        cvData.education.map((edu, idx) => React.createElement(Text, { key: idx }, `${edu.degree || ''} - ${edu.institution || ''} (${edu.year || ''})`))
      ) : null
    )
  );
}

function PremiumModernTemplate({ cvData, showWatermark, watermarkText }) {
  return React.createElement(Document, null,
    React.createElement(Page, { size: 'A4', style: [styles.page, { padding: 0 }] },
      React.createElement(Watermark, { showWatermark, watermarkText }),
      React.createElement(View, { style: { flexDirection: 'row', minHeight: '100%' } },
        React.createElement(View, { style: { width: '30%', backgroundColor: '#2f2f2f', padding: 24 } },
          React.createElement(Text, { style: { fontSize: 20, color: '#fff', fontWeight: 'bold', marginBottom: 16 } }, cvData.name || 'Your Name'),
          React.createElement(ContactBlock, { cvData, dark: true }),
          cvData.skills?.length ? React.createElement(View, { style: { marginTop: 24 } },
            React.createElement(Text, { style: { color: '#fff', fontSize: 12, fontWeight: 'bold', marginBottom: 8 } }, 'SKILLS'),
            cvData.skills.map((skill, idx) => React.createElement(Text, { key: idx, style: { color: '#eee', fontSize: 9, marginBottom: 4 } }, `• ${skill}`))
          ) : null
        ),
        React.createElement(View, { style: { width: '70%', padding: 32 } },
          cvData.professional_summary ? React.createElement(Section, { title: 'Professional Summary', variant: 'premium' }, React.createElement(Text, null, cvData.professional_summary)) : null,
          cvData.work_experience?.length ? React.createElement(Section, { title: 'Work Experience', variant: 'premium' },
            cvData.work_experience.map((job, idx) => React.createElement(View, { key: idx, style: { marginBottom: 10 } },
              React.createElement(Text, { style: styles.jobTitle }, job.role || ''),
              React.createElement(Text, { style: styles.jobCompany }, job.company || ''),
              React.createElement(Text, { style: styles.jobDate }, job.years || ''),
              job.achievements && job.achievements.map((ach, aidx) => React.createElement(Text, { key: aidx, style: styles.achievement }, `• ${ach}`))
            ))
          ) : null,
          cvData.education?.length ? React.createElement(Section, { title: 'Education', variant: 'premium' },
            cvData.education.map((edu, idx) => React.createElement(Text, { key: idx }, `${edu.degree || ''} - ${edu.institution || ''} (${edu.year || ''})`))
          ) : null
        )
      )
    )
  );
}

function ExecutiveElegantTemplate({ cvData, showWatermark, watermarkText }) {
  return React.createElement(Document, null,
    React.createElement(Page, { size: 'A4', style: [styles.page, { padding: 34, borderTop: '12px solid #111' }] },
      React.createElement(Watermark, { showWatermark, watermarkText }),
      React.createElement(View, { style: { marginBottom: 22, paddingBottom: 14, borderBottom: '2px solid #111' } },
        React.createElement(Text, { style: { fontSize: 26, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1 } }, cvData.name || 'Your Name'),
        React.createElement(ContactBlock, { cvData })
      ),
      cvData.professional_summary ? React.createElement(Section, { title: 'Executive Profile', variant: 'executive' }, React.createElement(Text, null, cvData.professional_summary)) : null,
      cvData.work_experience?.length ? React.createElement(Section, { title: 'Leadership & Experience', variant: 'executive' },
        cvData.work_experience.map((job, idx) => React.createElement(View, { key: idx, style: { marginBottom: 12 } },
          React.createElement(Text, { style: [styles.jobTitle, { fontSize: 13 }] }, job.role || ''),
          React.createElement(Text, { style: styles.jobCompany }, job.company || ''),
          React.createElement(Text, { style: styles.jobDate }, job.years || ''),
          job.achievements && job.achievements.map((ach, aidx) => React.createElement(Text, { key: aidx, style: styles.achievement }, `• ${ach}`))
        ))
      ) : null,
      cvData.skills?.length ? React.createElement(Section, { title: 'Core Competencies', variant: 'executive' }, React.createElement(Text, null, cvData.skills.join('  |  '))) : null,
      cvData.education?.length ? React.createElement(Section, { title: 'Education', variant: 'executive' },
        cvData.education.map((edu, idx) => React.createElement(Text, { key: idx }, `${edu.degree || ''} - ${edu.institution || ''} (${edu.year || ''})`))
      ) : null
    )
  );
}

const CVDocument = ({ cvData, showWatermark = false, watermarkText = 'SAMPLE PREVIEW', template = {} }) => {
  const templateId = String(template.id || '').trim();

  if (templateId === 'premium_modern') {
    return React.createElement(PremiumModernTemplate, { cvData, showWatermark, watermarkText });
  }

  if (templateId === 'executive_elegant') {
    return React.createElement(ExecutiveElegantTemplate, { cvData, showWatermark, watermarkText });
  }

  return React.createElement(BasicCleanTemplate, { cvData, showWatermark, watermarkText });
};

// =====================================================
// NORMALIZE CV DATA
// =====================================================
function normalizeCVData(cvData) {
  if (!cvData || typeof cvData !== 'object') {
    throw new Error('cvData is required and must be an object');
  }
  return {
    name: cvData.name || '',
    phone: cvData.phone || '',
    email: cvData.email || '',
    location: cvData.location || '',
    professional_summary: cvData.professional_summary || '',
    work_experience: Array.isArray(cvData.work_experience) ? cvData.work_experience : [],
    skills: Array.isArray(cvData.skills) ? cvData.skills : [],
    education: Array.isArray(cvData.education) ? cvData.education : []
  };
}

// =====================================================
// GENERATE PDF BUFFER
// =====================================================
async function generatePDFBuffer(cvData, showWatermark = false, watermarkText = 'TAI247 PREVIEW', template = {}) {
  const normalized = normalizeCVData(cvData);
  const document = React.createElement(CVDocument, { cvData: normalized, showWatermark, watermarkText, template });
  return await pdf(document).toBuffer();
}

// =====================================================
// UPLOAD TO SUPABASE WITH RETRY
// =====================================================
async function uploadWithRetry(bucketName, buffer, fileName, maxRetries = 3) {
  let lastError;
  for (let i = 0; i < maxRetries; i++) {
    try {
      const { error } = await supabase.storage.from(bucketName).upload(fileName, buffer, {
        contentType: 'application/pdf',
        upsert: false
      });
      if (!error) return;
      lastError = new Error(`Storage upload failed: ${error.message}`);
      if (i < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
      }
    } catch (error) {
      lastError = error;
      if (i < maxRetries - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
      }
    }
  }
  throw lastError;
}

async function uploadToSupabase(bucketName, buffer, userId, prefix, makePrivate = false) {
  const fileName = `${prefix}_${userId}_${randomUUID()}.pdf`;
  await uploadWithRetry(bucketName, buffer, fileName);
  
  if (makePrivate) {
    const { data: signedData, error: signedError } = await supabase.storage
      .from(bucketName)
      .createSignedUrl(fileName, 21600);
    if (signedError) throw new Error(`Signed URL failed: ${signedError.message}`);
    return { fileName, url: signedData.signedUrl };
  }
  const { data: publicData } = supabase.storage.from(bucketName).getPublicUrl(fileName);
  return { fileName, url: publicData.publicUrl };
}

// =====================================================
// GENERATE PREVIEW PDF (watermarked)
// =====================================================
async function generatePDFPreview(cvData, userId, template = {}) {
  try {
    const buffer = await generatePDFBuffer(cvData, true, `TAI247 PREVIEW - ${String(template.name || 'SAMPLE').toUpperCase()}`, template);
    const result = await uploadToSupabase('cv-previews', buffer, userId, `preview_${template.id || 'default'}`, false);
    logger.info({ userId, url: result.url }, 'Preview PDF generated');
    return result;
  } catch (error) {
    logger.error({ error, userId }, 'Failed to generate preview PDF');
    throw new Error(`Preview PDF generation failed: ${error.message}`);
  }
}

// =====================================================
// GENERATE CLEAN PDF (no watermark)
// =====================================================
async function generatePDFClean(cvData, userId, cvId, template = {}) {
  try {
    if (!cvId) throw new Error('cvId is required for clean PDF generation');
    const buffer = await generatePDFBuffer(cvData, false, 'TAI247 PREVIEW', template);
    const result = await uploadToSupabase('cv-clean', buffer, userId, `clean_${cvId}`, true);
    logger.info({ userId, cvId, url: result.url }, 'Clean PDF generated');
    return result;
  } catch (error) {
    logger.error({ error, userId, cvId }, 'Failed to generate clean PDF');
    throw new Error(`Clean PDF generation failed: ${error.message}`);
  }
}

module.exports = {
  generatePDFPreview,
  generatePDFClean
};
