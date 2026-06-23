const dotenv = require('dotenv');
const { z } = require('zod');
const path = require('path');
const fs = require('fs');

const envPath = path.join(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'staging']).default('production'),
  PORT: z.coerce.number().int().positive().default(3500),
  SESSION_SECRET: z.string().min(32),
  
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  SUPABASE_ANON_KEY: z.string().min(20),
  
  REDIS_HOST: z.string().default('127.0.0.1'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  
  GROQ_API_KEY: z.string().min(20),
  DEEPSEEK_API_KEY: z.string().min(20),
  GEMINI_API_KEY: z.string().min(20),
  
  WABA_GATEWAY_URL: z.string().url().default('http://127.0.0.1:7910'),
  TAI_ARTIFACT_ROOT: z.string().default('/tmp/tai-artifacts'),
  TAI_ARTIFACT_PUBLIC_URL: z.string().optional().default(''),
  TAI_ARTIFACT_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
  
  PAYSTACK_SECRET_KEY: z.string().min(10),
  PAYSTACK_PUBLIC_KEY: z.string().min(10),
  
  ADMIN_EMAIL: z.string().email(),
  ADMIN_API_KEY: z.string().optional().default(''),
  ADMIN_PHONE: z.string().min(10),
  
  PRICE_CV_BASIC: z.coerce.number().int().min(0).default(500),
  PRICE_CV_PREMIUM: z.coerce.number().int().min(0).default(1500),
  PRICE_CV_EXECUTIVE: z.coerce.number().int().min(0).default(2500),
  EXCHANGE_RATE_NGN_USD: z.coerce.number().positive().default(1500),
  
  CB_WABA_FAILURE_THRESHOLD: z.coerce.number().int().positive().default(5),
  CB_WABA_TIMEOUT_MS: z.coerce.number().int().positive().default(30000)
});

let config;
try {
  config = envSchema.parse(process.env);
} catch (error) {
  console.error('\n❌ ENVIRONMENT VALIDATION FAILED:\n');
  if (error.errors) {
    error.errors.forEach((err) => {
      console.error(`   ✗ ${err.path.join('.')}: ${err.message}`);
    });
  }
  console.error('\n💡 Add missing variables to .env file\n');
  process.exit(1);
}

console.log('\n🚀 TAI247 Configuration loaded');
console.log(`   Environment: ${config.NODE_ENV}`);
console.log(`   Port: ${config.PORT}`);
console.log(`   WABA Gateway: ${config.WABA_GATEWAY_URL}`);

module.exports = config;
