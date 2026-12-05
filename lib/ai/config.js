"use strict";

function integer(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getAiConfig(env = process.env) {
  const geminiApiKey = env.GEMINI_API_KEY;
  const assistModel = env.GEMINI_MODEL || "models/gemini-flash-latest";

  return {
    shared: {
      supabaseUrl: env.SUPABASE_URL,
      supabaseAnonKey: env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY,
      geminiApiKey,
      allowedOrigin: env.ALLOWED_ORIGIN || "*",
    },
    assist: {
      model: assistModel,
      fallbackModel: env.GEMINI_FALLBACK_MODEL || (
        assistModel === "models/gemini-flash-latest"
          ? "models/gemini-3.1-flash-lite"
          : "models/gemini-flash-latest"
      ),
      retryDelayMs: integer(env.GEMINI_ASSIST_RETRY_DELAY_MS, 1200),
      dailyLimit: 3,
    },
  };
}

function missingRequiredConfig(config) {
  const shared = config?.shared || {};
  return [
    ["SUPABASE_URL", shared.supabaseUrl],
    ["SUPABASE_ANON_KEY", shared.supabaseAnonKey],
    ["GEMINI_API_KEY", shared.geminiApiKey],
  ].filter(([, value]) => !value).map(([name]) => name);
}

module.exports = { getAiConfig, missingRequiredConfig };
