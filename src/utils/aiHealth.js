import { env } from '../config/env.js';

async function fetchWithTimeout(targetUrl, headers, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(targetUrl, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Probes an external AI service base origin (/health, falling back to / on 404/405).
 */
export async function probeAiServiceHealth({ url, headers = {}, timeoutMs = 2500 }) {
  if (!url) {
    return { status: 'unconfigured', http_status: null, latency_ms: null };
  }

  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    return { status: 'disconnected', http_status: null, latency_ms: null };
  }

  const startedAt = Date.now();
  try {
    let response = await fetchWithTimeout(`${origin}/health`, headers, timeoutMs);

    if (response.status === 404 || response.status === 405) {
      const remainingMs = Math.max(200, timeoutMs - (Date.now() - startedAt));
      response = await fetchWithTimeout(`${origin}/`, headers, remainingMs);
    }

    const latencyMs = Date.now() - startedAt;
    return {
      status: response.ok ? 'connected' : 'degraded',
      http_status: response.status,
      latency_ms: latencyMs,
    };
  } catch {
    return { status: 'disconnected', http_status: null, latency_ms: null };
  }
}

/**
 * Checks connectivity for AI Recommendation, Chatbot (RAG), and Sentiment services in parallel.
 */
export async function checkAiServicesHealth({ timeoutMs = 2500 } = {}) {
  const recommendationUrl = env.AI_MODEL?.RECOMMENDATION_URL || env.AI_MODEL?.CAT_WEBHOOK_URL || '';
  const recommendationHeaders = env.AI_MODEL?.INBOUND_TOKEN
    ? { Authorization: `Bearer ${env.AI_MODEL.INBOUND_TOKEN}` }
    : {};

  const chatbotUrl = env.RAG?.WEBHOOK_URL || '';
  const chatbotHeaders = env.RAG?.INBOUND_TOKEN
    ? { Authorization: `Bearer ${env.RAG.INBOUND_TOKEN}` }
    : {};

  const activeSentiment = env.SENTIMENT?.BASE_URL
    ? env.SENTIMENT
    : env.MODEL_REVIEW_SENTIMENT;
  const sentimentUrl = activeSentiment?.BASE_URL || '';
  const sentimentHeaders = activeSentiment?.API_KEY
    ? { [activeSentiment.API_KEY_HEADER || 'X-API-Key']: activeSentiment.API_KEY }
    : {};

  const modelReviewSentiment = env.MODEL_REVIEW_SENTIMENT;
  const modelReviewSentimentUrl = modelReviewSentiment?.BASE_URL || '';
  const modelReviewSentimentHeaders = modelReviewSentiment?.API_KEY
    ? { [modelReviewSentiment.API_KEY_HEADER || 'X-Sentiment-Key']: modelReviewSentiment.API_KEY }
    : {};

  const [aiRecommendation, aiChatbot, aiSentiment, aiModelReviewSentiment] = await Promise.all([
    probeAiServiceHealth({ url: recommendationUrl, headers: recommendationHeaders, timeoutMs }),
    probeAiServiceHealth({ url: chatbotUrl, headers: chatbotHeaders, timeoutMs }),
    probeAiServiceHealth({ url: sentimentUrl, headers: sentimentHeaders, timeoutMs }),
    probeAiServiceHealth({
      url: modelReviewSentimentUrl,
      headers: modelReviewSentimentHeaders,
      timeoutMs,
    }),
  ]);

  return {
    ai_recommendation: aiRecommendation,
    ai_chatbot: aiChatbot,
    ai_sentiment: aiSentiment,
    ai_model_review_sentiment: aiModelReviewSentiment,
  };
}
