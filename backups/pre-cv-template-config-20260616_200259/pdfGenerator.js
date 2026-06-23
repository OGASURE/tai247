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
// CV DOCUMENT COMPONENT
// =====================================================
const CVDocument = ({ cvData, showWatermark = false, watermarkText = 'SAMPLE PREVIEW' }) => (
  React.createElement(Document, null,
    React.createElement(Page, { size: 'A4', style: styles.page },
      showWatermark ? React.createElement(Text, { style: styles.watermark, fixed: true }, watermarkText) : null,
      React.createElement(View, { style: styles.header },
        React.createElement(Text, { style: styles.name }, cvData.name || 'Your Name'),
        React.createElement(View, null,
          cvData.phone ? React.createElement(Text, { style: styles.contactLine }, `Phone: ${cvData.phone}`) : null,
          cvData.email ? React.createElement(Text, { style: styles.contactLine }, `Email: ${cvData.email}`) : null,
          cvData.location ? React.createElement(Text, { style: styles.contactLine }, `Location: ${cvData.location}`) : null
        )
      ),
      cvData.professional_summary ? React.createElement(View, { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, 'Professional Summary'),
        React.createElement(Text, null, cvData.professional_summary)
      ) : null,
      cvData.work_experience && cvData.work_experience.length > 0 ? React.createElement(View, { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, 'Work Experience'),
        cvData.work_experience.map((job, idx) => React.createElement(View, { key: idx, style: { marginBottom: 10 } },
          React.createElement(Text, { style: styles.jobTitle }, job.role || ''),
          React.createElement(Text, { style: styles.jobCompany }, job.company || ''),
          React.createElement(Text, { style: styles.jobDate }, job.years || ''),
          job.achievements && job.achievements.map((ach, aidx) => React.createElement(Text, { key: aidx, style: styles.achievement }, `• ${ach}`))
        ))
      ) : null,
      cvData.skills && cvData.skills.length > 0 ? React.createElement(View, { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, 'Skills'),
        React.createElement(Text, null, cvData.skills.join('  •  '))
      ) : null,
      cvData.education && cvData.education.length > 0 ? React.createElement(View, { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, 'Education'),
        cvData.education.map((edu, idx) => React.createElement(View, { key: idx, style: { marginBottom: 5 } },
          React.createElement(Text, null, `${edu.degree || ''} - ${edu.institution || ''} (${edu.year || ''})`)
        ))
      ) : null,
      showWatermark ? React.createElement(Text, { style: styles.note, fixed: true }, 'Watermarked preview - Payment required for clean copy') : null
    )
  )
);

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
async function generatePDFBuffer(cvData, showWatermark = false, watermarkText = 'TAI247 PREVIEW') {
  const normalized = normalizeCVData(cvData);
  const document = React.createElement(CVDocument, { cvData: normalized, showWatermark, watermarkText });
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
async function generatePDFPreview(cvData, userId) {
  try {
    const buffer = await generatePDFBuffer(cvData, true, 'TAI247 PREVIEW - SAMPLE');
    const result = await uploadToSupabase('cv-previews', buffer, userId, 'preview', false);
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
async function generatePDFClean(cvData, userId, cvId) {
  try {
    if (!cvId) throw new Error('cvId is required for clean PDF generation');
    const buffer = await generatePDFBuffer(cvData, false);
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
