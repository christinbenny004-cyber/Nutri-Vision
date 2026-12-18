const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createInferenceClient,
  isUnknownFoodLabel,
  resolveBaseUrl,
} = require('../src/services/inferenceClient');

test('resolveBaseUrl strips trailing /infer and slashes consistently', () => {
  assert.equal(resolveBaseUrl('http://127.0.0.1:8000/infer'), 'http://127.0.0.1:8000');
  assert.equal(resolveBaseUrl('http://inference:8000/infer/'), 'http://inference:8000');
  assert.equal(resolveBaseUrl('http://inference:8000/'), 'http://inference:8000');
});

test('checkHealth reports degraded when models_loaded is false even if status says healthy', async () => {
  const client = createInferenceClient({
    inferenceUrl: 'http://inference:8000/infer',
    httpAdapter: {
      get: async () => ({ data: { status: 'healthy', models_loaded: false } }),
      post: async () => { throw new Error('unused'); },
      postMultipart: async () => { throw new Error('unused'); },
    },
  });

  assert.equal(await client.checkHealth(), 'degraded');
});

test('checkHealth reports healthy when status is healthy and models_loaded is true, and unreachable on error', async () => {
  const okClient = createInferenceClient({
    httpAdapter: {
      get: async () => ({ data: { status: 'healthy', models_loaded: true } }),
      post: async () => ({ data: {} }),
      postMultipart: async () => ({ data: {} }),
    },
  });
  assert.equal(await okClient.checkHealth(), 'healthy');

  const downClient = createInferenceClient({
    httpAdapter: {
      get: async () => { throw new Error('ECONNREFUSED'); },
      post: async () => ({ data: {} }),
      postMultipart: async () => ({ data: {} }),
    },
  });
  assert.equal(await downClient.checkHealth(), 'unreachable');
});

test('analyzeMealImage filters unknowns, enriches via RAG, sorts by confidence, and renumbers food_id', async () => {
  assert.equal(isUnknownFoodLabel('Unknown Food'), true);
  assert.equal(isUnknownFoodLabel('unknown_food'), true);
  assert.equal(isUnknownFoodLabel('  '), true);
  assert.equal(isUnknownFoodLabel('Pizza'), false);

  const client = createInferenceClient({
    httpAdapter: {
      get: async () => ({ data: { status: 'healthy', models_loaded: true } }),
      postMultipart: async () => ({
        data: {
          detections: [
            { food_id: 'item_9', label: 'Unknown Food', confidence: 0.99, yolo_confidence: 0.9 },
            { food_id: 'item_2', label: 'Salad', confidence: 0.72, yolo_confidence: 0.8, top_5_alternatives: [] },
            { food_id: 'item_1', label: 'Pizza', confidence: 0.91, yolo_confidence: 0.85, top_5_alternatives: ['Flatbread'] },
          ],
          image_flags: { low_lighting: false, low_resolution: false, single_item_fallback: false },
          model_version: 'v0.4.0-detection+classification+rag',
        },
      }),
      post: async (_url, body) => ({
        data: {
          display_name: body.label,
          calories_kcal: body.label === 'Pizza' ? 266 : 120,
          retrieval_method: 'exact',
        },
      }),
    },
  });

  const result = await client.analyzeMealImage({
    filePath: '/tmp/fake.jpg',
    originalFilename: 'meal.jpg',
    mimeType: 'image/jpeg',
  });

  assert.equal(result.detections.length, 2);
  assert.equal(result.detections[0].label, 'Pizza');
  assert.equal(result.detections[0].food_id, 'item_1');
  assert.equal(result.detections[0].nutrition.calories_kcal, 266);
  assert.equal(result.detections[1].label, 'Salad');
  assert.equal(result.detections[1].food_id, 'item_2');
  assert.equal(result.nutrition_database_status, 'rag_enabled_usda_ifct');
});

test('resolveFoodNutrition falls back to static lookup table when RAG endpoint fails and never returns unknown_food', async () => {
  const client = createInferenceClient({
    httpAdapter: {
      get: async () => ({ data: {} }),
      postMultipart: async () => ({ data: {} }),
      post: async () => { throw new Error('timeout'); },
    },
  });

  const pizza = await client.resolveFoodNutrition({ label: 'pizza' });
  assert.equal(pizza.usedRag, false);
  assert.ok(pizza.nutrition);
  assert.equal(pizza.nutrition.retrieval_method, 'exact');

  const unknown = await client.resolveFoodNutrition({ label: 'Unknown Food' });
  assert.equal(unknown.usedRag, false);
  assert.equal(unknown.nutrition, null);
});

test('analyzeMealImage maps ECONNREFUSED to a structured 503 INFERENCE_UNREACHABLE error', async () => {
  const client = createInferenceClient({
    inferenceUrl: 'http://127.0.0.1:8000/infer',
    httpAdapter: {
      get: async () => ({ data: {} }),
      post: async () => ({ data: {} }),
      postMultipart: async () => {
        const err = new Error('connect ECONNREFUSED 127.0.0.1:8000');
        err.code = 'ECONNREFUSED';
        throw err;
      },
    },
  });

  await assert.rejects(
    () =>
      client.analyzeMealImage({
        filePath: '/tmp/fake.jpg',
        originalFilename: 'meal.jpg',
        mimeType: 'image/jpeg',
      }),
    (err) => {
      assert.equal(err.statusCode, 503);
      assert.equal(err.code, 'INFERENCE_UNREACHABLE');
      assert.match(err.message, /127\.0\.0\.1:8000/);
      return true;
    }
  );
});
