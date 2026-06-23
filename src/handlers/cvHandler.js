const { getQueue } = require('../config/queue');
const { setUserState, getUserState, deleteUserState } = require('../config/redis');
const { safeSendMessage, safeQueueAdd } = require('../utils/messageHelpers');
const logger = require('../utils/logger');

const CV_DONE_WORDS = new Set(['done', 'preview', 'generate', 'generate cv', 'create cv', 'make cv', 'finish', 'continue']);
const CV_END_WORDS = new Set(['end', 'cancel', 'stop', 'quit']);
const CV_RESTART_WORDS = new Set(['restart cv', 'start again', 'new cv', 'start cv again', 'end start cv']);

function normalizeText(value) {
  return String(value || '').trim();
}

function isBareName(text) {
  const value = normalizeText(text);
  if (!/^[a-zA-Z .'-]{2,60}$/.test(value)) return false;
  const bad = /\b(cv|done|end|cancel|skip|yes|no|preview|generate|sell|work|school|waec|oshodi|lagos|provision|food)\b/i;
  return !bad.test(value) && value.split(/\s+/).length <= 4;
}

function detectLanguageAndTone(text) {
  const lower = normalizeText(text).toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);
  const pidginScore = ['dey', 'na', 'abeg', 'oya', 'wetin', 'sabi', 'don', 'make', 'be'].filter(w => words.includes(w)).length;
  return {
    language: pidginScore > 0 ? 'pidgin' : 'english',
    tone: {
      formality: /\b(please|sir|ma|thank you|kindly)\b/i.test(lower) ? 'formal' : 'casual',
      frustrated: /\b(tired|confused|hard|difficult|stress|annoying|not working|again)\b/i.test(lower),
      unsure: /\b(maybe|not sure|i think|i don't remember|i dont remember|can't remember|cant remember|no idea)\b/i.test(lower)
    }
  };
}

function inferStrengths(text) {
  const lower = normalizeText(text).toLowerCase();
  const strengths = new Set();

  const maps = [
    { re: /\b(sell|selling|sales|shop|store|provision|provisions|market|trader|business)\b/i, skills: ['Customer Service', 'Sales', 'Stock Management'] },
    { re: /\b(food|cook|chef|kitchen|catering)\b/i, skills: ['Food Preparation', 'Customer Service', 'Time Management'] },
    { re: /\b(teacher|teaching|tutor|lesson|school)\b/i, skills: ['Teaching', 'Communication', 'Lesson Planning'] },
    { re: /\b(driver|driving|delivery|transport)\b/i, skills: ['Time Management', 'Navigation', 'Customer Service'] },
    { re: /\b(cleaner|cleaning|househelp|domestic)\b/i, skills: ['Attention to Detail', 'Time Management', 'Reliability'] },
    { re: /\b(manager|supervisor|leader|manage)\b/i, skills: ['Leadership', 'Team Coordination', 'Problem Solving'] }
  ];

  for (const item of maps) if (item.re.test(lower)) item.skills.forEach(s => strengths.add(s));
  return Array.from(strengths).slice(0, 8);
}

function detectStuckOrUnsure(text) {
  return /\b(i don't know|i dont know|don't know|dont know|i don't remember|i dont remember|can't remember|cant remember|not sure|no idea|skip)\b/i.test(normalizeText(text));
}

function extractCVClues(text, existing = {}) {
  const value = normalizeText(text);

  const clues = {
    name: null,
    location: null,
    hasWork: false,
    hasEducation: false,
    hasContact: false,
    strengths: inferStrengths(value),
    languageTone: detectLanguageAndTone(value),
    stuckOrUnsure: detectStuckOrUnsure(value)
  };

  const namePatterns = [
    /\bmy name is\s+([a-zA-Z][a-zA-Z .'-]{1,60})/i,
    /\bmy name be\s+([a-zA-Z][a-zA-Z .'-]{1,60})/i,
    /\bmy name na\s+([a-zA-Z][a-zA-Z .'-]{1,60})/i,
    /\bi be\s+([a-zA-Z][a-zA-Z .'-]{1,60})/i,
    /\bme be\s+([a-zA-Z][a-zA-Z .'-]{1,60})/i,
    /\bi am\s+([a-zA-Z][a-zA-Z .'-]{1,60})/i,
    /\bi'm\s+([a-zA-Z][a-zA-Z .'-]{1,60})/i,
    /\bname\s*[:\-]\s*([a-zA-Z][a-zA-Z .'-]{1,60})/i
  ];

  for (const pattern of namePatterns) {
    const match = value.match(pattern);
    if (match?.[1]) {
      clues.name = match[1]
        .replace(/\b(and|from|i live|i love|i work|i sell|i dey|i they|dey|they|sell|selling|work|worked|have|has|for)\b.*$/i, '')
        .trim()
        .replace(/\s+/g, ' ');
      break;
    }
  }

  if (!clues.name && !existing.name && isBareName(value)) {
    clues.name = value.replace(/\s+/g, ' ');
  }

  const locationPatterns = [
    /\bi live in\s+([^.,\n]{2,80})/i,
    /\bi live at\s+([^.,\n]{2,80})/i,
    /\bi love at\s+([^.,\n]{2,80})/i,
    /\bi stay in\s+([^.,\n]{2,80})/i,
    /\bi dey\s+(?:stay|live)\s+(?:for|in|at)\s+([^.,\n]{2,80})/i,
    /\bi they\s+(?:stay|live)\s+(?:for|in|at)\s+([^.,\n]{2,80})/i,
    /\bi am from\s+([^.,\n]{2,80})/i,
    /\blocation\s*[:\-]\s*([^.,\n]{2,80})/i,
    /\baddress\s*[:\-]\s*([^.,\n]{2,80})/i,
    /\bfor\s+([a-zA-Z][a-zA-Z ]{2,60})$/i
  ];

  for (const pattern of locationPatterns) {
    const match = value.match(pattern);
    if (match?.[1]) {
      clues.location = match[1].trim().replace(/\s+/g, ' ');
      break;
    }
  }

  clues.hasContact = /(\+?\d[\d\s-]{7,})/.test(value) || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value);
  clues.hasEducation = /\b(school|waec|neco|nabteb|university|polytechnic|college|certificate|degree|diploma|ssce|bsc|ond|hnd|msc)\b/i.test(value);
  clues.hasWork = /\b(work|worked|sell|selling|business|apprentice|teacher|driver|tailor|hair|barber|security|cashier|sales|shop|store|provision|provisions|food|cleaner|cook|manager|supervisor)\b/i.test(value);

  return clues;
}

function mergeExtracted(existing = {}, clues = {}) {
  return {
    name: existing.name || clues.name || null,
    location: existing.location || clues.location || null,
    hasWork: Boolean(existing.hasWork || clues.hasWork),
    hasEducation: Boolean(existing.hasEducation || clues.hasEducation),
    hasContact: Boolean(existing.hasContact || clues.hasContact),
    strengths: Array.from(new Set([...(existing.strengths || []), ...(clues.strengths || [])])).slice(0, 10),
    language: clues.languageTone?.language || existing.language || 'english',
    tone: clues.languageTone?.tone || existing.tone || { formality: 'casual', frustrated: false, unsure: false },
    stuckCount: Number(existing.stuckCount || 0) + (clues.stuckOrUnsure ? 1 : 0)
  };
}

function buildProgressSummary(extracted = {}) {
  const items = [];
  if (extracted.name) items.push(`✓ Name: ${extracted.name}`);
  if (extracted.location) items.push(`✓ Location: ${extracted.location}`);
  if (extracted.hasWork) items.push(`✓ Work/business background noted`);
  if (extracted.hasEducation) items.push(`✓ Education/certificate details noted`);
  if (extracted.hasContact) items.push(`✓ Contact details noted`);
  if (extracted.strengths?.length) items.push(`✓ Strengths: ${extracted.strengths.slice(0, 4).join(', ')}`);
  return items.length >= 2 ? `\n\nSo far I have:\n${items.join('\n')}` : '';
}

function getStrengthSentence(extracted = {}, lang = 'english') {
  const strengths = extracted.strengths?.slice(0, 3) || [];
  if (!strengths.length) return '';
  return lang === 'pidgin'
    ? `\n\nThat one show say you get ${strengths.join(', ')}. I go highlight am well for your CV.`
    : `\n\nThat shows ${strengths.join(', ')}. I’ll highlight those strengths in your CV.`;
}

function getNextGentleQuestion(extracted = {}) {
  const lang = extracted.language || 'english';

  if (extracted.stuckCount >= 2) return `\n\nWe can work with what you already have. Type DONE and I’ll prepare the best CV draft possible.`;

  if (!extracted.name) {
    return lang === 'pidgin'
      ? `\n\nWhich name make I put for the CV? You fit type only the name, or type SKIP.`
      : `\n\nWhat name should I put on the CV? You can type only the name, or type SKIP.`;
  }

  if (!extracted.hasWork) {
    return lang === 'pidgin'
      ? `\n\nYou dey work, run business, or you don do any work before? Even informal work dey okay.`
      : `\n\nDo you currently work, run a business, or have any previous work experience? Even informal work is okay.`;
  }

  if (!extracted.hasEducation) {
    return lang === 'pidgin'
      ? `\n\nYou get school, certificate, training, or apprenticeship make I add? If you no remember date, no wahala.`
      : `\n\nDo you have any school, certificate, training, or apprenticeship I should add? If you don't remember dates, that's fine.`;
  }

  if (!extracted.hasContact) {
    return lang === 'pidgin'
      ? `\n\nYou fit send phone number, email, or location if you want am for the CV. You fit skip anyone.`
      : `\n\nYou can also send phone number, email, or location if you want them on the CV. You may skip any one you don't want to include.`;
  }

  return lang === 'pidgin'
    ? `\n\nYou fit send more details or type DONE make I prepare your CV preview.`
    : `\n\nYou can send more details or type DONE and I’ll prepare your CV preview.`;
}

function buildConsultantReply(text, extracted = {}, isFirstInput = false) {
  const clues = extractCVClues(text, extracted);
  const lang = extracted.language || clues.languageTone?.language || 'english';

  let opening = lang === 'pidgin' ? 'Good, I don note am.' : 'Good, I’ve noted that.';

  if (clues.name) opening = lang === 'pidgin' ? `Okay ${clues.name}, I don note am.` : `Okay ${clues.name}, I’ve noted that.`;
  else if (clues.location) opening = lang === 'pidgin' ? `Nice, I don note your location as ${clues.location}.` : `Nice, I’ve noted your location as ${clues.location}.`;
  else if (clues.hasWork) opening = lang === 'pidgin' ? `That one useful. I don note your work/business background.` : `That’s useful. I’ve noted your work/business background.`;
  else if (clues.hasEducation) opening = lang === 'pidgin' ? `Good. I don note your school/certificate details.` : `Great, I’ve noted your education/certificate details.`;
  else if (clues.hasContact) opening = lang === 'pidgin' ? `Good, I don note your contact details.` : `Good, I’ve noted your contact details.`;

  let reassurance = isFirstInput
    ? `\n\nDon’t worry, you don’t need to arrange it perfectly. I’ll organize it for you.`
    : lang === 'pidgin' ? `\n\nNo pressure. Send wetin you remember.` : `\n\nNo pressure. Send only what you remember.`;

  if (clues.stuckOrUnsure) {
    reassurance = lang === 'pidgin'
      ? `\n\nNo wahala. Many people no remember exact dates or details. We go use wetin you remember.`
      : `\n\nNo problem. Many people don’t remember exact dates or details. We’ll work with what you remember.`;
  }

  return opening + getStrengthSentence(extracted, lang) + reassurance + buildProgressSummary(extracted) + getNextGentleQuestion(extracted);
}

function getFriendlyStartMessage() {
  return (
    `👋 Great, I’ll help you build your CV.\n\n` +
    `For now, text works best.\n` +
    `You can type anything you remember about yourself, work, school, skills, phone, email, or location.\n\n` +
    `Don’t worry if some details are missing.\n` +
    `You can type SKIP anytime.\n\n` +
    `Send whatever you have, and I’ll organize it for you.`
  );
}

async function queueCVGeneration(from, user, combinedInput, messageId) {
  const queue = getQueue();
  if (!queue) throw new Error('Queue unavailable');

  await safeQueueAdd(
    queue,
    'cv-generation',
    { from, userId: user.id, userInput: combinedInput, messageId },
    { jobId: `cv-generation-${String(messageId).replace(/[^a-zA-Z0-9_-]/g, '-')}` }
  );
}

async function startNewCVSession(from) {
  await setUserState(from, 'cv_intake', {
    entries: [],
    extracted: {
      name: null,
      location: null,
      hasWork: false,
      hasEducation: false,
      hasContact: false,
      strengths: [],
      language: 'english',
      tone: { formality: 'casual', frustrated: false, unsure: false },
      stuckCount: 0
    },
    startedAt: Date.now()
  }, 86400);
}

async function handleCVIntent(from, user, userInput, messageId, cvFeature) {
  if (!cvFeature?.is_enabled) {
    await safeSendMessage(from, '📄 CV service is temporarily unavailable. Please try again later.', 'cv_disabled');
    return;
  }

  await startNewCVSession(from);
  await safeSendMessage(from, getFriendlyStartMessage(), 'cv_intake_started');
}

async function handleCVIntake(from, user, processedInput, messageId, cvFeature) {
  const userState = await getUserState(from);
  if (!userState || userState.state !== 'cv_intake') return false;

  if (!cvFeature?.is_enabled) {
    await deleteUserState(from);
    await safeSendMessage(from, '📄 CV service is temporarily unavailable. Please try again later.', 'cv_disabled');
    return true;
  }

  const text = normalizeText(processedInput);
  const lower = text.toLowerCase();

  if (CV_END_WORDS.has(lower)) {
    await deleteUserState(from);
    await safeSendMessage(from, '✅ CV session ended. Type "cv" anytime to start again.', 'cv_intake_ended');
    return true;
  }

  if (CV_RESTART_WORDS.has(lower)) {
    await startNewCVSession(from);
    await safeSendMessage(from, `✅ I’ve started a fresh CV session.\n\n${getFriendlyStartMessage()}`, 'cv_intake_restarted');
    return true;
  }

  if (lower === 'cv') {
    await safeSendMessage(
      from,
      `You’re already building a CV.\n\nContinue sending details, type DONE to preview, type END to stop, or type "restart cv" to start afresh.`,
      'cv_already_active'
    );
    return true;
  }

  const currentEntries = Array.isArray(userState.data?.entries) ? userState.data.entries : [];

  if (CV_DONE_WORDS.has(lower)) {
    if (currentEntries.length === 0) {
      await safeSendMessage(from, `No problem, but I need at least a little information to start.\n\nExample: "My name is Aisha, I sell provisions"`, 'cv_intake_needs_input');
      return true;
    }

    try {
      await queueCVGeneration(from, user, currentEntries.join('\n\n'), messageId);
      await deleteUserState(from);
      await safeSendMessage(from, `Perfect. I’ll prepare your CV draft now.\n\nIf some details are missing, I’ll still make the best version possible.`, 'cv_generation_started');
    } catch (error) {
      logger.error({ error: error.message, messageId }, 'Failed to queue CV from intake');
      await safeSendMessage(from, '❌ CV service is busy. Please try again shortly.', 'cv_queue_failed');
    }
    return true;
  }

  if (!text) {
    await safeSendMessage(from, 'Please send any detail you have, or type DONE if you are ready.', 'cv_empty_input');
    return true;
  }

  const nextEntries = [...currentEntries, text].slice(-20);
  const clues = extractCVClues(text, userState.data?.extracted);
  const extracted = mergeExtracted(userState.data?.extracted, clues);

  await setUserState(from, 'cv_intake', {
    ...userState.data,
    entries: nextEntries,
    extracted,
    updatedAt: Date.now()
  }, 86400);

  await safeSendMessage(
    from,
    buildConsultantReply(text, extracted, currentEntries.length === 0),
    currentEntries.length === 0 ? 'cv_intake_first_input' : 'cv_intake_more_input'
  );

  return true;
}

module.exports = { handleCVIntent, handleCVIntake };
