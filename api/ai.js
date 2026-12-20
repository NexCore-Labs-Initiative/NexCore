/**
 * NexCore AI — combined serverless endpoint.
 * Public discovery and authenticated dashboard assist share this entry point.
 */

const { createClient } = require("@supabase/supabase-js");
const { GoogleGenAI } = require("@google/genai");
const { createAssistHandler } = require("../lib/ai/assist");
const { authenticateUser } = require("../lib/ai/auth");
const { getAiConfig, missingRequiredConfig } = require("../lib/ai/config");
const { isGeminiQuotaError } = require("../lib/ai/gemini");
const { applyCors } = require("../lib/ai/http");
const { createDiscovery } = require("../lib/ai/discovery");
const { checkRateLimit } = require("../lib/api/rateLimit");

function createAiHandler({
  createClientImpl = createClient,
  GoogleGenAIImpl = GoogleGenAI,
  env = process.env,
  logger = console,
} = {}) {
  const config = getAiConfig(env);
  const discover = createDiscovery({ createClient: createClientImpl, config: config.shared, logger });
  const handleAssist = createAssistHandler({
    GoogleGenAI: GoogleGenAIImpl,
    config: { ...config.assist, geminiApiKey: config.shared.geminiApiKey },
    logger,
  });

  return async function aiHandler(req, res) {
    try {
      applyCors(res, config.shared.allowedOrigin);
      if (req.method === "OPTIONS") return res.status(200).end();

      if (String(req.query?.chat || '') === '1') {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(410).json({ code: 'chat_retired' });
      }

      if (String(req.query?.discover || '') === '1') {
        res.setHeader('Cache-Control', 'no-store');
        if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
        const limit = checkRateLimit(req, { scope: 'intelligence-discovery', limit: 60 });
        if (!limit.allowed) { res.setHeader('Retry-After', limit.retryAfter); return res.status(429).json({ code: 'rate_limited' }); }
        try {
          return res.status(200).json(await discover(req.query.q, req.query.locale, req.query.filter));
        } catch {
          return res.status(503).json({ code: 'search_unavailable' });
        }
      }

      const missing = missingRequiredConfig(config);
      if (missing.length > 0) {
        logger.error("Missing AI environment variables:", missing);
        return res.status(500).json({
          error: "Server misconfigured",
          details: "Missing SUPABASE_URL, SUPABASE_ANON_KEY, or GEMINI_API_KEY",
        });
      }

      const auth = await authenticateUser({
        headers: req.headers,
        createClient: createClientImpl,
        supabaseUrl: config.shared.supabaseUrl,
        supabaseAnonKey: config.shared.supabaseAnonKey,
      });
      if (!auth.ok) {
        if (auth.authError) logger.error("Auth error:", auth.authError.message);
        return res.status(auth.status).json({ error: auth.error });
      }

      return await handleAssist(req, res, auth.supabase, auth.user);
    } catch (error) {
      logger.error("AI endpoint crash:", error);
      if (isGeminiQuotaError(error)) {
        return res.status(503).json({ error: "AI temporarily unavailable", details: "Quota exceeded. Try later." });
      }
      return res.status(500).json({ error: "Gemini API failed", details: error?.message || String(error) });
    }
  };
}

const handler = createAiHandler();
module.exports = handler;
module.exports.createAiHandler = createAiHandler;
