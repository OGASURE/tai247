const Groq = require('groq-sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const axios = require('axios');
const { z } = require('zod');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('../config/env');
const pino = require('pino');
const { checkCircuitBreaker, recordSuccess, recordFailure } = require('./circuitBreaker');
const { recordAICost } = require('../config/database');

const logger = pino({ level: config.LOG_LEVEL || 'info' });

// Initialize AI clients
const groq = new Groq({ apiKey: config.GROQ_API_KEY });
const genAI = new GoogleGenerativeAI(config.GEMINI_API_KEY);

// =====================================================
// ZOD VALIDATION SCHEMAS
// =====================================================
const CVDataSchema = z.object({
  name: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  location: z.string().nullable(),
  professional_summary: z.string(),
  work_experience: z.array(z.object({
    company: z.string(),
    role: z.string(),
    years: z.string(),
    achievements: z.array(z.string()),
    generated: z.boolean().optional()
  })),
  skills: z.array(z.string()),
  education: z.array(z.object({
    institution: z.string(),
    degree: z.string(),
    year: z.string(),
    generated: z.boolean().optional()
  })),
  template_tier: z.enum(['basic', 'premium', 'executive']).optional(),
  generated_fields: z.array(z.string()).optional(),
  ask_user: z.string().nullable().optional()
});

const LedgerDataSchema = z.object({
  type: z.enum(['sale', 'expense']),
  item: z.string(),
  quantity: z.number().int().positive(),
  unit_price: z.number().nullable(),
  total: z.number(),
  requires_confirmation: z.boolean(),
  suggested_response: z.string()
});

const VALID_INTENTS = ['cv', 'sales', 'expense', 'report', 'cover_letter', 'receipt', 'agent', 'help'];

// =====================================================
// MEDIA VALIDATION - EXPANDED FOR WHATSAPP VOICE NOTES
// =====================================================
const MAX_AUDIO_SIZE = 25 * 1024 * 1024; // 25MB
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_AUDIO_TYPES = [
  'audio/ogg', 'audio/aac', 'audio/mp4', 'audio/mpeg',
  'audio/opus', 'audio/amr', 'application/octet-stream'
];
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function validateMedia(media, type) {
  if (type === 'audio') {
    if (!ALLOWED_AUDIO_TYPES.includes(media.mimeType)) {
      throw new Error(`Unsupported audio format: ${media.mimeType}`);
    }
    if (media.buffer.length > MAX_AUDIO_SIZE) {
      throw new Error(`Audio file too large: ${(media.buffer.length / 1024 / 1024).toFixed(2)}MB (max 25MB)`);
    }
  } else if (type === 'image') {
    if (!ALLOWED_IMAGE_TYPES.includes(media.mimeType)) {
      throw new Error(`Unsupported image format: ${media.mimeType}`);
    }
    if (media.buffer.length > MAX_IMAGE_SIZE) {
      throw new Error(`Image file too large: ${(media.buffer.length / 1024 / 1024).toFixed(2)}MB (max 10MB)`);
    }
  }
}

// =====================================================
// SAFE JSON PARSER WITH RETRY
// =====================================================
function safeJsonParse(content, context) {
  try {
    let cleanContent = content;
    if (cleanContent.startsWith('```json')) {
      cleanContent = cleanContent.replace(/```json\n?/g, '').replace(/```\n?/g, '');
    } else if (cleanContent.startsWith('```')) {
      cleanContent = cleanContent.replace(/```\n?/g, '');
    }
    return JSON.parse(cleanContent);
  } catch (error) {
    logger.error({ error: error.message, content: content.substring(0, 500), context }, 'Failed to parse AI JSON response');
    throw new Error(`Invalid JSON response from AI: ${error.message}`);
  }
}

async function safeParseWithRetry(content, context, maxRetries = 2) {
  let currentContent = content;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return safeJsonParse(currentContent, context);
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      logger.warn({ attempt: i + 1, context }, 'JSON parse failed, retrying with cleaned content');
      const jsonMatch = currentContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) currentContent = jsonMatch[0];
    }
  }
}

// =====================================================
// TIMEOUT, RETRY, AND CIRCUIT BREAKER HELPERS
// =====================================================
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms))
  ]);
}

async function withRetry(fn, maxRetries = 3, baseDelay = 1000, circuitName = null) {
  let lastError;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      if (circuitName) {
        const state = await checkCircuitBreaker(circuitName);
        if (state === 'open') {
          throw new Error(`Circuit breaker ${circuitName} is open - service unavailable`);
        }
      }
      
      const result = await fn();
      if (circuitName) await recordSuccess(circuitName);
      return result;
    } catch (error) {
      lastError = error;
      if (circuitName) await recordFailure(circuitName);
      
      if (i < maxRetries - 1) {
        const delay = baseDelay * Math.pow(2, i);
        logger.warn({ attempt: i + 1, maxRetries, delay, error: error.message }, 'Retrying AI call');
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
}

// =====================================================
// DOWNLOAD WHATSAPP MEDIA
// =====================================================
async function downloadWhatsAppMedia(mediaId) {
  const gatewayBase = String(config.WABA_GATEWAY_URL || 'http://127.0.0.1:7910').replace(/\/$/, '');
  const mediaUrl = `${gatewayBase}/internal/media/${encodeURIComponent(mediaId)}`;

  try {
    const response = await axios.get(mediaUrl, {
      responseType: 'arraybuffer',
      timeout: 60000
    });

    return {
      buffer: Buffer.from(response.data),
      mimeType: response.headers['x-media-mime-type'] || response.headers['content-type'] || 'application/octet-stream'
    };
  } catch (error) {
    const status = error.response?.status;
    let details = error.message;

    if (error.response?.data) {
      try {
        details = Buffer.isBuffer(error.response.data)
          ? error.response.data.toString('utf8')
          : JSON.stringify(error.response.data);
      } catch (_) {}
    }

    throw new Error(`Gateway media download failed${status ? ` (${status})` : ''}: ${details}`);
  }
}
// =====================================================
// CV SYSTEM PROMPT
// =====================================================
const CV_SYSTEM_PROMPT = `You are a professional CV writer for the Nigerian job market.

RULES:
- Understand ANY language (Yoruba, Hausa, Igbo, Pidgin, English, French, Arabic)
- Extract: name, phone, email, location, work history, skills, education
- If information missing, generate a reasonable placeholder and mark it with "generated": true
- Determine template_tier based on user's seniority and request (executive > premium > basic)
- Output ONLY valid JSON

OUTPUT FORMAT:
{
  "name": "string or null",
  "phone": "string or null",
  "email": "string or null",
  "location": "string or null",
  "professional_summary": "string",
  "work_experience": [
    {
      "company": "string",
      "role": "string",
      "years": "string",
      "achievements": ["string"],
      "generated": true/false
    }
  ],
  "skills": ["string"],
  "education": [
    {
      "institution": "string",
      "degree": "string",
      "year": "string",
      "generated": true/false
    }
  ],
  "template_tier": "basic" or "premium" or "executive",
  "generated_fields": ["list of fields invented"],
  "ask_user": "specific question for missing critical info"
}`;

const LEDGER_SYSTEM_PROMPT = `You are a ledger entry parser for Nigerian merchants.\n\nYou must output valid JSON only.\n\nYou must output valid JSON only.

RULES:
- Understand ANY language (Yoruba, Hausa, Igbo, Pidgin, English)
- Translate common local item names into clear ledger item names when obvious.
- Yoruba/Pidgin examples:
  epo = oil or palm oil
  ewa = beans
  eja = fish
  eja aro = smoked fish
  garri = garri
  iresi/rice = rice
  akara = bean cake
  keke = tricycle transport
  owo transport = transport expense
- If item meaning is unclear, keep the original words instead of inventing.
- Extract: type (sale/expense), item, quantity, unit_price, total
- "for" with quantity > 1 is ambiguous → ask confirmation
- No "for" = unit price ("3 charger 500" = 3 × 500 = 1500)
- "32k" = 32000, "1.5k" = 1500, "N45,000" = 45000
- Never calculate unit prices from a total

OUTPUT FORMAT:
{
  "type": "sale" or "expense",
  "item": "string",
  "quantity": number,
  "unit_price": number or null,
  "total": number,
  "pricing_mode",
  "requires_confirmation": boolean,
  "suggested_response": "string for user confirmation"
}`;

const INTENT_SYSTEM_PROMPT = `Classify the user intent. Return only one word from this list: cv, sales, expense, report, cover_letter, receipt, agent, help.

Examples:
- "make me a CV" → cv
- "I want a resume" → cv
- "I sold 3 phones" → sales
- "record expense" → expense
- "show me report" → report
- "I need cover letter" → cover_letter
- "create receipt" → receipt
- "talk to human" → agent
- anything else → help`;

// =====================================================
// GENERATE CV
// =====================================================
async function generateCV(userMessage) {
  const startTime = Date.now();
  
  const result = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        messages: [
          { role: 'system', content: CV_SYSTEM_PROMPT },
          { role: 'user', content: userMessage }
        ],
        model: config.GROQ_CV_MODEL || 'llama-3.3-70b-versatile',
        temperature: 0.7,
        response_format: { type: 'json_object' }
      }),
      60000,
      'Groq CV generation'
    );
  }, 3, 2000, 'groq');
  
  const parsed = await safeParseWithRetry(result.choices[0].message.content, 'CV generation');
  const validated = CVDataSchema.parse(parsed);
  
  validated.input_tokens = result.usage?.prompt_tokens || 0;
  validated.output_tokens = result.usage?.completion_tokens || 0;
  validated.latency_ms = Date.now() - startTime;
  
  return validated;
}

// =====================================================
// PARSE TRANSACTION
// =====================================================
async function parseTransaction(userMessage, transactionType) {
  const startTime = Date.now();
  const systemPrompt = `${LEDGER_SYSTEM_PROMPT}\nTransaction type expected: ${transactionType}`;
  
  const result = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage }
        ],
        model: config.GROQ_LEDGER_MODEL || 'llama-3.3-70b-versatile',
        temperature: 0.3,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Groq ledger parsing'
    );
  }, 3, 2000, 'groq');
  
  const parsed = await safeParseWithRetry(result.choices[0].message.content, 'Ledger parsing');
  const validated = LedgerDataSchema.parse(parsed);
  
  validated.input_tokens = result.usage?.prompt_tokens || 0;
  validated.output_tokens = result.usage?.completion_tokens || 0;
  validated.latency_ms = Date.now() - startTime;
  
  return validated;
}

// =====================================================
// CLASSIFY INTENT
// =====================================================
async function classifyIntent(userMessage) {
  try {
    const result = await withRetry(async () => {
      return await withTimeout(
        groq.chat.completions.create({
          messages: [
            { role: 'system', content: INTENT_SYSTEM_PROMPT },
            { role: 'user', content: userMessage }
          ],
          model: config.GROQ_INTENT_MODEL || 'llama-3.1-8b-instant',
          temperature: 0.1
        }),
        10000,
        'Groq intent classification'
      );
    }, 2, 1000, 'groq');
    
    const rawIntent = result.choices[0].message.content.trim().toLowerCase();
    
    if (VALID_INTENTS.includes(rawIntent)) {
      return rawIntent;
    }
    
    logger.warn({ rawIntent, userMessage: userMessage.substring(0, 100) }, 'Unknown intent from AI, defaulting to help');
    return 'help';
  } catch (error) {
    logger.error({ error: error.message }, 'Intent classification failed, defaulting to help');
    return 'help';
  }
}

// =====================================================
// TRANSCRIBE AUDIO
// =====================================================
async function transcribeAudio(mediaId) {
  let media;
  let tempFile = null;
  const startTime = Date.now();
  
  try {
    media = await downloadWhatsAppMedia(mediaId);
    validateMedia(media, 'audio');
    
    const tempId = crypto.randomBytes(8).toString('hex');
    tempFile = path.join('/tmp', `audio_${tempId}.ogg`);
    
    fs.writeFileSync(tempFile, media.buffer);
    
    const transcription = await withRetry(async () => {
      return await withTimeout(
        groq.audio.transcriptions.create({
          file: fs.createReadStream(tempFile),
          model: 'whisper-large-v3-turbo',
          language: 'en',
          response_format: 'text'
        }),
        30000,
        'Groq audio transcription'
      );
    }, 3, 2000, 'groq');
    
    // Record transcription cost
    await recordAICost(
      'system',
      'transcription',
      'groq_whisper',
      0,
      transcription.length,
      0.006,
      Date.now() - startTime
    );
    
    return transcription;
  } catch (error) {
    logger.error({ error: error.message, mediaId }, 'Audio transcription failed');
    throw error;
  } finally {
    if (tempFile && fs.existsSync(tempFile)) {
      try {
        fs.unlinkSync(tempFile);
      } catch (unlinkError) {
        logger.error({ error: unlinkError.message, tempFile }, 'Failed to delete temp audio file');
      }
    }
  }
}

// =====================================================
// EXTRACT IMAGE TEXT with OCR cost tracking
// =====================================================
async function extractImageText(mediaId) {
  let media;
  const startTime = Date.now();
  
  try {
    media = await downloadWhatsAppMedia(mediaId);
    validateMedia(media, 'image');
    
    const visionModel = genAI.getGenerativeModel({ model: config.GEMINI_VISION_MODEL || 'gemini-1.5-flash' });
    const imageData = media.buffer.toString('base64');
    
    const result = await withRetry(async () => {
      return await withTimeout(
        visionModel.generateContent([
          { text: 'Extract all text from this image. Return only the extracted text, no explanations.' },
          { inlineData: { mimeType: media.mimeType, data: imageData } }
        ]),
        30000,
        'Gemini vision OCR'
      );
    }, 3, 2000, 'gemini');
    
    const extractedText = result.response.text();
    
    // Record OCR cost
    await recordAICost(
      'system',
      'vision',
      'gemini_flash',
      0,
      extractedText.length,
      0.002,
      Date.now() - startTime
    );
    
    return extractedText;
  } catch (error) {
    logger.error({ error: error.message, mediaId }, 'Image text extraction failed');
    throw error;
  }
}

// =====================================================
// EXTRACT DOCUMENT TEXT with OCR cost tracking
// =====================================================
async function extractDocumentText(mediaId) {
  let media;
  const startTime = Date.now();
  
  try {
    media = await downloadWhatsAppMedia(mediaId);
    
    if (media.mimeType === 'application/pdf') {
      try {
        const pdfParse = require('pdf-parse');
        const text = await pdfParse(media.buffer);
        if (text.text && text.text.trim().length > 100) {
          await recordAICost(
            'system',
            'vision',
            'pdf_parse',
            0,
            text.text.length,
            0.001,
            Date.now() - startTime
          );
          return text.text;
        }
        logger.info('PDF text extraction minimal, falling back to Gemini');
      } catch (pdfError) {
        logger.warn({ error: pdfError.message }, 'PDF parse failed, falling back to Gemini');
      }
    }
    
    const visionModel = genAI.getGenerativeModel({ model: config.GEMINI_VISION_MODEL || 'gemini-1.5-flash' });
    const imageData = media.buffer.toString('base64');
    
    const result = await withRetry(async () => {
      return await withTimeout(
        visionModel.generateContent([
          { text: 'Extract all text from this document. Return only the extracted text, no explanations.' },
          { inlineData: { mimeType: media.mimeType, data: imageData } }
        ]),
        30000,
        'Gemini document OCR'
      );
    }, 3, 2000, 'gemini');
    
    const extractedText = result.response.text();
    
    await recordAICost(
      'system',
      'vision',
      'gemini_flash',
      0,
      extractedText.length,
      0.002,
      Date.now() - startTime
    );
    
    return extractedText;
  } catch (error) {
    logger.error({ error: error.message, mediaId }, 'Document text extraction failed');
    throw error;
  }
}

async function parseLedgerEdit(currentEntry, userCorrection) {
  const prompt = `You are editing a business ledger entry.

Return valid JSON only.



LEDGER OUTPUT CONTRACT — LLM INTERPRETS ONLY:
- Do NOT calculate unit_price.
- Do NOT calculate total from unit price.
- For each entry, output:
  item, quantity, price, price_type
- price_type must be one of:
  "group_total", "unit_price", "ambiguous"
- If user says each/per/@/x, price_type="unit_price".
- If user says total/for all/altogether, price_type="group_total".
- If user says quantity + item + bare amount, use price_type="group_total" for Nigerian/Pidgin merchant speech unless truly unclear.
- For unclear cases, price_type="ambiguous".
- unit_price must be null.
- total must be null.
- Native code calculates unit_price and total.

Examples:
"25packs Kokoro Egg 40000" => price=40000, price_type="group_total", unit_price=null, total=null
"10 loafs Jumba bread 15000" => price=15000, price_type="group_total", unit_price=null, total=null
"Coke 5 @ 1000" => price=1000, price_type="unit_price", unit_price=null, total=null
"Coke 5 1000" => price=1000, price_type="ambiguous", unit_price=null, total=null

ABSOLUTE JSON OUTPUT RULE:
- Never output arithmetic expressions in JSON.
- Never output division like 40000 / 25.
- For pricing_mode="total", set unit_price=null and total=<amount>.
- For pricing_mode="unit", set unit_price=<amount> and total=null.
- Native code calculates the missing side after JSON is parsed.
- JSON numbers must be literal numbers only.

CRITICAL LEDGER PRICING RULES — FOLLOW STRICTLY:
- LLM must interpret only. Native code calculates.
- For pricing_mode="total": set total=<amount>, unit_price=null. Do NOT divide.
- For pricing_mode="unit": set unit_price=<amount>, total=null is allowed. Do NOT multiply if unsure.
- For pricing_mode="ambiguous": set ambiguity_price=<amount>, unit_price=0, total=0.
- NEVER output arithmetic expressions. JSON must contain numbers/null only, never 40000 / 25.
- JSON values must be final literals only. NEVER output formulas like 40000 / 25. Output 1600.
- All unit_price and total values must be numeric JSON numbers, not strings, not expressions.
- NEVER inflate totals.
- If user writes quantity + item + bare amount, do NOT assume the amount is per unit.
- Example: "40packs Kokoro Egg 50000" MUST NOT become unit_price 50000 and total 2000000.
- Example: "10 loafs Jumba bread 15000" MUST NOT become unit_price 15000 and total 150000.
- If there is no clear EACH/PER/@/X/UNIT indicator, mark pricing_mode="ambiguous".
- For ambiguous entries set:
  is_ambiguous=true
  ambiguity_price=<bare amount>
  unit_price=0
  total=0
- If user says "for 50000" after a quantity phrase, treat as total unless each/per/@/x is present.
- Nigerian/Pidgin merchant speech often states group totals. Avoid assuming EACH unless explicitly stated.

Important pricing_mode rules:
- pricing_mode must be one of: "unit", "total", "ambiguous", or null.
- If user says each, per, apiece, at, @, x, multiply, for one, every, unit price, rate, then pricing_mode = "unit".
- If user says total, altogether, for all, all together, final amount, lump sum, then pricing_mode = "total".
- If user gives quantity and price but no clear unit/total indicator, pricing_mode = "ambiguous".
- Examples:
  "I sell grounded banana 10 packs 20100 each" => pricing_mode "unit", unit_price 20100, total 201000
  "I sold 10 crates egg at 20000 each" => pricing_mode "unit", unit_price 20000, total 200000
  "10 carton noodles @ 15000 each" => pricing_mode "unit", unit_price 15000, total 150000
  "Mo ta eja 4, each 15000" => pricing_mode "unit", unit_price 15000, total 60000
  "I sell Coke 5 @ 1000" => pricing_mode "unit", unit_price 1000, total 5000
  "I sell Coke 5 x 1000" => pricing_mode "unit", unit_price 1000, total 5000
  "I sell Coke 5 for 1000 each" => pricing_mode "unit", unit_price 1000, total 5000
  "I sell grounded banana 10 packs total 20100" => pricing_mode "total", total 20100, unit_price 2010
  "I sold 10 crates egg for total 20000" => pricing_mode "total", total 20000, unit_price 2000
  "I sell Coke 5 1000" => pricing_mode "ambiguous".


Current entry:
${JSON.stringify(currentEntry, null, 2)}

User correction:
${userCorrection}

Rules:
- Understand typo-heavy merchant messages.
- The user may send many changes in one message.
- Examples:
  "change item to Beans, quantity to 3, price to 50000"
  "change item to Beans
   change quantity to 3
   change price to 50000"
  "na beans, qantity 3, price 50000"
- "qantity", "quanity", "quanty", "qnty", "qty" all mean quantity.
- "price", "unit", "unit price", "rate" mean unit_price.
- "amount", "total", "final amount" mean total.
- "change to expense", "make it expense", "na expense" means type = "expense".
- "change to sale", "make it sale", "na sale" means type = "sale".
- Extract all requested changes.
- Supported fields: item, quantity, unit_price, total, type.
- type must be "sale" or "expense".
- Do not invent values.
- Return {} if no clear edit.

JSON format:
{
  "item": "string optional",
  "quantity": number optional,
  "unit_price": number optional,
  "total": number optional,
  "type": "sale or expense optional"
}`;

  const completion = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'You are a typo-tolerant JSON ledger edit parser. Return valid JSON only.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Ledger edit parser'
    );
  }, 2, 1000, 'groq');

  const content = completion.choices?.[0]?.message?.content || '{}';
  return safeJsonParse(content, 'ledger_edit');
}

module.exports = {
  generateCV,
  parseTransaction,
  parseLedgerEdit,
  classifyIntent,
  transcribeAudio,
  extractImageText,
  extractDocumentText
};


async function classifyLedgerFollowup(userMessage, recentEntries = [], activeState = null) {
  const prompt = `
You are TAI247 Ledger follow-up intent router.

User message:
${userMessage}

Active state:
${JSON.stringify(activeState || {}, null, 2)}

Recent ledger entries:
${JSON.stringify((recentEntries || []).slice(0, 10), null, 2)}

Decide what the user wants.

Return JSON only:
{
  "intent": "correction" | "edit" | "delete" | "report" | "new_entry" | "help" | "unrelated",
  "confidence": "high" | "medium" | "low",
  "target_item_hint": "string or null",
  "target_ref_hint": "string or null",
  "natural_reply": "short natural response in the user's tone"
}

Rules:
- If user says there is a mistake, error, wrong record, wrong item, wrong amount, "mistake don dey", "error don dey one place", "mo ti record nonsense", "e no correct", classify as correction.
- If user says fix/change/correct a previous ledger entry, classify as correction.
- If user says you missed a word, forgot a word, did not add something to an item, or says "you did not add plastic to the elubo", classify as correction.
- For "you did not add plastic to the elubo", target_item_hint should be "Elubo" and natural_reply should ask to update the item name.
- If user gives a fresh sale/expense entry, classify as new_entry.
- If user asks report/summary/profit/balance, classify as report.
- If unsure but message appears related to recent ledger work, classify as correction with medium confidence and ask which entry.
- Do not execute. Classify only.
`;

  const completion = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'Return strict JSON only.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Ledger followup classifier'
    );
  }, 2, 1000, 'groq');

  const content = completion.choices?.[0]?.message?.content || '{}';
  return safeJsonParse(content, 'ledger_followup_classify');
}

async function parseBulkTransaction(userInput, intentType = 'sale') {
  const prompt = `
You are TAI247 Ledger Assistant for real merchants.

Understand this message and return ledger entries.

User message:
${userInput}

Intent hint:
${intentType}

Your job:
- Understand the user's language and business meaning.
- Extract every sale/expense entry.
- Decide whether the amount is unit price, total price, or ambiguous.
- If unclear, write a natural clarification message.
- Return JSON only.

Supported language:
English, Nigerian Pidgin, Yoruba, Hausa, Igbo, French, Spanish, Twi/Akan/Fante.

Rules:
- Do not invent item names.
- Preserve item wording if unsure.
- Extract multiple entries from "and", commas, line breaks, or natural listing.
- CRITICAL ITEM/QUANTITY RULE:
  If user writes ITEM + NUMBER + UNIT + PRICE, the NUMBER is quantity and UNIT is packaging/unit, not item name.
  "Grounded Pepper 4 pack for 16000" => item="Grounded Pepper", quantity=4, amount=16000, amount_mode="group_total"
  "Grounded Pepper 4 packs for 16000" => item="Grounded Pepper", quantity=4, amount=16000, amount_mode="group_total"
  "Milo 2 cartons @ 25000" => item="Milo", quantity=2, amount=25000, amount_mode="unit_price"
  "Yellow Rice one bag for 40000" => item="Yellow Rice", quantity=1, amount=40000, amount_mode="group_total"
  "Elubo one plastic 3000" => item="Elubo plastic", quantity=1, amount=3000, amount_mode="ambiguous"
  "Elubo 1 plastic 3000" => item="Elubo plastic", quantity=1, amount=3000, amount_mode="ambiguous"
  If a packaging/unit word follows the product name, keep the product name plus unit as item when it describes how the product is sold.
  Do not reduce "Elubo one plastic" to item="plastic".
  NEVER output item="Grounded Pepper 4 pack" with quantity=1.
- If amount means each/per/@/x/for one, amount_mode = "unit_price".
- The symbols @ and x ALWAYS mean unit price when used like item qty @ price or item qty x price.
- The words each, per, apiece, unit, rate ALWAYS mean unit price.
- Examples:
  "coke 5 @ 1000" => item="coke", quantity=5, amount=1000, amount_mode="unit_price"
  "coke 5 x 1000" => item="coke", quantity=5, amount=1000, amount_mode="unit_price"
  "coke 5 each 1000" => item="coke", quantity=5, amount=1000, amount_mode="unit_price"

- If amount means total/for all/altogether/group price, amount_mode = "group_total".
- If the user writes item + quantity + bare amount without each/per/@/x/for/total, set amount_mode="ambiguous".
- Examples:
  "coke 5 1000" => amount_mode="ambiguous"
  "bread 10 15000" => amount_mode="ambiguous"
  "rice 4 80000" => amount_mode="ambiguous"
- Do not assume bare amount is total or unit price.
- If truly unclear, amount_mode = "ambiguous".
- Do not output formulas.
- Numbers must be plain JSON numbers only.

Return this JSON shape:
{
  "entries": [
    {
      "type": "sale",
      "item": "Kokoro Egg",
      "quantity": 25,
      "amount": 40000,
      "amount_mode": "group_total",
      "buyer": null,
      "missing_fields": []
    }
  ],
  "needs_confirmation": false,
  "clarification_message": null,
  "warnings": []
}

For ambiguous:
{
  "entries": [
    {
      "type": "sale",
      "item": "Coke",
      "quantity": 5,
      "amount": 1000,
      "amount_mode": "ambiguous",
      "buyer": null,
      "missing_fields": []
    }
  ],
  "needs_confirmation": true,
  "clarification_message": "I want to confirm before I save this. You sold 5 Coke for ₦1,000. Is ₦1,000 for one Coke or for all 5?",
  "warnings": []
}
`;

  const completion = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'You are a strict JSON ledger interpreter. Return JSON only. Do not calculate formulas.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Bulk ledger parser'
    );
  }, 2, 1000, 'groq');

  const content = completion.choices?.[0]?.message?.content || '{}';
  return safeJsonParse(content, 'bulk_ledger_parse');
}


async function parseLedgerClarification(entries, userReply) {
  const prompt = `
You are TAI247 Ledger clarification interpreter.

Original ambiguous entries:
${JSON.stringify(entries, null, 2)}

User clarification reply:
${userReply}

Task:
- Understand the user's reply.
- Decide for each entry whether the amount means "each" or "total".
- Return JSON only.
- Do not calculate money.
- If the user gives a replacement amount in the clarification, include it as "amount".
- Example: original bread amount is 15000, but user says "1000 per bread" => {"mode":"each","amount":1000}.
- Use entry index from the original entries array.

Return format:
{
  "choices": [
    { "index": 0, "mode": "each", "amount": 1000 },
    { "index": 1, "mode": "total", "amount": null }
  ],
  "unresolved": []
}

Rules:
- "each", "per", "for one", "one item", "one coke", "one bag" => mode "each"
- "all", "total", "for all", "altogether", "everything" => mode "total"
- If user says "5 coke at 1000 each", coke is each.
- If user says "15000 for all the bread", bread is total.
- If user says "80000 for each bag of rice", rice is each.
- If unclear, put the index in unresolved.
`;

  const completion = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'Return strict JSON only. Do not calculate.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Ledger clarification parser'
    );
  }, 2, 1000, 'groq');

  const content = completion.choices?.[0]?.message?.content || '{}';
  return safeJsonParse(content, 'ledger_clarification_parse');
}

module.exports.parseBulkTransaction = parseBulkTransaction;

module.exports.parseLedgerClarification = parseLedgerClarification;

module.exports.classifyLedgerFollowup = classifyLedgerFollowup;

async function parseLedgerCorrectionIntent({ userMessage, currentEntry = null, recentEntries = [] }) {
  const prompt = `
You are TAI247 Ledger Correction Agent.

Your job:
Understand what the merchant wants to do with a ledger record.

You DO NOT execute database actions.
You ONLY return strict JSON.

User message:
${userMessage}

Current edit entry:
${JSON.stringify(currentEntry || null, null, 2)}

Recent entries:
${JSON.stringify((recentEntries || []).slice(0, 10), null, 2)}

Allowed actions:
- update
- delete
- cancel
- done
- clarify

Return JSON only:
{
  "action": "update|delete|cancel|done|clarify",
  "target_ref": null,
  "target_item_hint": null,
  "updates": {
    "item": null,
    "quantity": null,
    "unit_price": null,
    "total": null,
    "type": null
  },
  "confidence": 0.0,
  "reply": "short natural reply"
}

Rules:
- "remove it", "delete it", "take am comot", "remove that one", "that entry duplicate" => action delete.
- "done", "finish", "finish editing" => action done.
- "cancel", "leave it", "no do again" => action cancel.
- "item is Bayern Flour", "na Bayern Flour", "the item suppose be Bayern Flour" => update item.
- "you did not add plastic to elubo" => update item using current/recent item plus missing word.
- "quantity is 4", "qty suppose be 4" => update quantity.
- "price per one is 4000", "each one na 4000" => update unit_price.
- "total is 16000", "total suppose be 16000" => update total.
- If the user is clearly correcting the current edit entry, use currentEntry.
- If unsure which entry, action clarify.
- Do not invent numbers.
- Do not calculate totals here.
`;

  const completion = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'Return strict JSON only.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Ledger correction intent parser'
    );
  }, 2, 1000, 'groq');

  const content = completion.choices?.[0]?.message?.content || '{}';
  return safeJsonParse(content, 'ledger_correction_intent');
}

module.exports.parseLedgerCorrectionIntent = parseLedgerCorrectionIntent;

async function parseLedgerCorrectionIntent({ userMessage, currentEntry = null, recentEntries = [] }) {
  const prompt = `
You are TAI247 Ledger Correction Agent.

Your job:
Understand what the merchant wants to do with a ledger record.

You DO NOT execute database actions.
You ONLY return strict JSON.

User message:
${userMessage}

Current edit entry:
${JSON.stringify(currentEntry || null, null, 2)}

Recent entries:
${JSON.stringify((recentEntries || []).slice(0, 10), null, 2)}

Allowed actions:
- update
- delete
- cancel
- done
- clarify

Return JSON only:
{
  "action": "update|delete|cancel|done|clarify",
  "target_ref": null,
  "target_item_hint": null,
  "updates": {
    "item": null,
    "quantity": null,
    "unit_price": null,
    "total": null,
    "type": null
  },
  "confidence": 0.0,
  "reply": "short natural reply"
}

Rules:
- "remove it", "delete it", "take am comot", "remove that one", "that entry duplicate" => action delete.
- "done", "finish", "finish editing" => action done.
- "cancel", "leave it", "no do again" => action cancel.
- "item is Bayern Flour", "na Bayern Flour", "the item suppose be Bayern Flour" => update item.
- "you did not add plastic to elubo" => update item using current/recent item plus missing word.
- "quantity is 4", "qty suppose be 4" => update quantity.
- "price per one is 4000", "each one na 4000" => update unit_price.
- "total is 16000", "total suppose be 16000" => update total.
- If the user is clearly correcting the current edit entry, use currentEntry.
- If unsure which entry, action clarify.
- Do not invent numbers.
- Do not calculate totals here.
`;

  const completion = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'Return strict JSON only.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Ledger correction intent parser'
    );
  }, 2, 1000, 'groq');

  const content = completion.choices?.[0]?.message?.content || '{}';
  return safeJsonParse(content, 'ledger_correction_intent');
}

module.exports.parseLedgerCorrectionIntent = parseLedgerCorrectionIntent;

async function reviewLedgerAction({ userMessage, intendedAction, candidateEntries = [], plannedAction = null }) {
  const prompt = `
You are TAI247 Ledger Action Reviewer.

Your job:
Check whether the planned native action truly matches what the merchant meant.

You DO NOT execute anything.
You ONLY review and return JSON.

User message:
${userMessage}

LLM intended action:
${JSON.stringify(intendedAction || null, null, 2)}

Candidate ledger entries:
${JSON.stringify((candidateEntries || []).slice(0, 10), null, 2)}

Native planned action:
${JSON.stringify(plannedAction || null, null, 2)}

Return JSON only:
{
  "approved": true,
  "confidence": 0.0,
  "reason": "short reason",
  "corrected_action": null,
  "user_reply": null
}

If native action is wrong, return:
{
  "approved": false,
  "confidence": 0.0,
  "reason": "why it is wrong",
  "corrected_action": {
    "intent": "ledger_create|ledger_edit|ledger_delete|ledger_clarify",
    "target_ref": null,
    "target_item": null,
    "updates": {
      "item": null,
      "quantity": null,
      "unit_price": null,
      "total": null,
      "type": null
    }
  },
  "user_reply": "natural message to user"
}

Important examples:

User says:
"you recorded Plastic as a separate item, remove that entry for plastic"
Native planned action creates a new entry.
=> approved=false
=> corrected_action.intent="ledger_delete"
=> target_item="plastic"

User says:
"item suppose be Bayern Flour"
Native planned action updates item.
=> approved=true

User says:
"no be any of those one"
Native planned action deletes or edits a random recent entry.
=> approved=false
=> corrected_action.intent="ledger_clarify"

Rules:
- If user asks to delete/remove/comot an entry, creating a new entry is wrong.
- If user says an item was recorded separately by mistake, likely delete the separate mistaken entry.
- If target is unclear, do not approve destructive action.
- Destructive actions need high confidence.
- Do not invent refs.
- Do not calculate money.
`;

  const completion = await withRetry(async () => {
    return await withTimeout(
      groq.chat.completions.create({
        model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'Return strict JSON only.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0,
        response_format: { type: 'json_object' }
      }),
      30000,
      'Ledger action reviewer'
    );
  }, 2, 1000, 'groq');

  const content = completion.choices?.[0]?.message?.content || '{}';
  return safeJsonParse(content, 'ledger_action_review');
}

module.exports.reviewLedgerAction = reviewLedgerAction;

// Router helper exports
module.exports.groq = groq;
module.exports.config = config;
module.exports.withRetry = withRetry;
module.exports.withTimeout = withTimeout;
module.exports.safeJsonParse = safeJsonParse;
