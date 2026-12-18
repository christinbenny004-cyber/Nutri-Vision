const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');

const NUTRITION_TABLE_PATH = path.join(__dirname, '..', 'data', 'nutrition_lookup_table.json');
const CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNABORTED',
]);

const isConnectionError = (err) => {
  if (!err) return false;
  if (err.code && CONNECTION_ERROR_CODES.has(err.code)) return true;
  return /ECONNREFUSED|ENOTFOUND|ECONNRESET|ETIMEDOUT/i.test(String(err.message || ''));
};

const loadStaticNutritionTable = (tablePath = NUTRITION_TABLE_PATH) => {
  try {
    if (fs.existsSync(tablePath)) {
      return JSON.parse(fs.readFileSync(tablePath, 'utf8'));
    }
  } catch (err) {
    console.warn('[Nutrition] Could not load static nutrition fallback table:', err.message);
  }
  return { items: {} };
};

const resolveBaseUrl = (inferenceUrl) => {
  const raw = inferenceUrl || process.env.INFERENCE_SERVICE_URL || 'http://127.0.0.1:8000/infer';
  return String(raw).replace(/\/infer\/?$/, '').replace(/\/+$/, '');
};

const normalizeKey = (label) => {
  if (!label) return '';
  return String(label)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
};

const isUnknownFoodLabel = (label) => {
  const normalized = String(label || '').trim().toLowerCase();
  return (
    !normalized ||
    normalized === 'unknown food' ||
    normalized === 'unknown_food' ||
    normalized.startsWith('unknown')
  );
};

const lookupStaticNutrition = (label, staticTable) => {
  const key = normalizeKey(label);
  if (!key || key === 'unknown_food' || key.startsWith('unknown')) {
    return null;
  }
  const items = (staticTable && staticTable.items) || {};
  const record = items[key];
  if (!record || String(record.source || '').toLowerCase() === 'estimated average') {
    return null;
  }
  return {
    ...record,
    fiber_g: record.fiber_g ?? null,
    sodium_mg: record.sodium_mg ?? null,
    cuisine: record.cuisine ?? null,
    category: record.category ?? null,
    summary: `Verified nutrition profile for ${record.display_name || label} per ${record.serving_unit || '100g'} from ${record.source || 'Static Table'}.`,
    typical_ingredients: record.typical_ingredients || [],
    retrieval_method: 'exact',
    retrieval_score: 1.0,
    citations: [
      {
        source: record.source || 'Verified Nutrition Table',
        id_or_ref: key,
        matched_label: record.display_name || label,
      },
    ],
    needs_review: false,
  };
};

const createAxiosHttpAdapter = () => ({
  get: (url, opts) => axios.get(url, opts),
  post: (url, body, opts) => axios.post(url, body, opts),
  postMultipart: (url, { filePath, originalFilename, mimeType }, opts = {}) => {
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), {
      filename: originalFilename,
      contentType: mimeType,
    });
    return axios.post(url, form, {
      ...opts,
      headers: {
        ...form.getHeaders(),
        ...(opts.headers || {}),
      },
    });
  },
});

const createInferenceClient = ({
  inferenceUrl,
  ragUrl,
  httpAdapter = createAxiosHttpAdapter(),
  staticTable = loadStaticNutritionTable(),
} = {}) => {
  const getBaseUrl = () => resolveBaseUrl(inferenceUrl);
  const getInferUrl = () => `${getBaseUrl()}/infer`;
  const getHealthUrl = () => `${getBaseUrl()}/health`;
  const getRagExtractUrl = () => ragUrl || process.env.RAG_SERVICE_URL || `${getBaseUrl()}/extract-food-details`;

  const resolveFoodNutrition = async ({ label, alternatives = [], context = null }) => {
    if (!label || !String(label).trim() || isUnknownFoodLabel(label)) {
      return { nutrition: null, usedRag: false };
    }

    try {
      const resp = await httpAdapter.post(
        getRagExtractUrl(),
        {
          label: String(label).trim(),
          alternatives: Array.isArray(alternatives) ? alternatives : [],
          context: context ? String(context) : null,
        },
        { timeout: 6000 }
      );
      return { nutrition: resp.data, usedRag: true };
    } catch (err) {
      console.warn(
        `[RAG Fallback] /extract-food-details unreachable for '${label}' (${err.message}); using static table.`
      );
      return { nutrition: lookupStaticNutrition(label, staticTable), usedRag: false };
    }
  };

  return {
    async checkHealth() {
      try {
        const res = await httpAdapter.get(getHealthUrl(), { timeout: 3000 });
        const data = res.data || {};
        if (data.status === 'healthy' && data.models_loaded !== false) {
          return 'healthy';
        }
        return 'degraded';
      } catch (_err) {
        return 'unreachable';
      }
    },

    resolveFoodNutrition,

    async analyzeMealImage({ filePath, originalFilename, mimeType }) {
      const inferUrl = getInferUrl();
      let response;
      try {
        response = await httpAdapter.postMultipart(
          inferUrl,
          { filePath, originalFilename, mimeType },
          { timeout: 30000 }
        );
      } catch (err) {
        if (isConnectionError(err)) {
          const unreachableErr = new Error(
            `Inference service unreachable at ${inferUrl}. Start it with: cd inference-service && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`
          );
          unreachableErr.statusCode = 503;
          unreachableErr.code = 'INFERENCE_UNREACHABLE';
          unreachableErr.cause = err;
          throw unreachableErr;
        }
        throw err;
      }

      const inferenceData = response.data || {};
      const recognized = (inferenceData.detections || []).filter(
        (det) => !isUnknownFoodLabel(det.label)
      );

      let usedRagCount = 0;
      const enriched = await Promise.all(
        recognized.map(async (det) => {
          const { nutrition, usedRag } = await resolveFoodNutrition({
            label: det.label,
            alternatives: det.top_5_alternatives || [],
            context: null,
          });
          if (usedRag) usedRagCount += 1;
          return {
            ...det,
            nutrition: nutrition || null,
          };
        })
      );

      enriched.sort((a, b) => {
        const confDiff = (b.confidence ?? 0) - (a.confidence ?? 0);
        if (confDiff !== 0) return confDiff;
        return (b.yolo_confidence ?? 0) - (a.yolo_confidence ?? 0);
      });

      const numbered = enriched.map((det, idx) => ({
        ...det,
        food_id: `item_${idx + 1}`,
      }));

      const nutritionDatabaseStatus =
        recognized.length === 0 || usedRagCount > 0
          ? 'rag_enabled_usda_ifct'
          : 'fallback_static_table';

      return {
        detections: numbered,
        image_flags: inferenceData.image_flags || {
          low_lighting: false,
          low_resolution: false,
          single_item_fallback: false,
        },
        model_version: inferenceData.model_version || 'v0.4.0-detection+classification+rag',
        nutrition_database_status: nutritionDatabaseStatus,
      };
    },
  };
};

module.exports = {
  createInferenceClient,
  createAxiosHttpAdapter,
  isConnectionError,
  isUnknownFoodLabel,
  normalizeKey,
  resolveBaseUrl,
  lookupStaticNutrition,
  loadStaticNutritionTable,
};
