const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createApp } = require('../src/app');
const { createInMemoryMealStore } = require('../src/services/mealStore');

const startTestServer = async (app) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

const makeStubInferenceClient = (overrides = {}) => ({
  checkHealth: async () => 'healthy',
  analyzeMealImage: async () => ({
    detections: [
      {
        food_id: 'item_1',
        label: 'Pizza',
        confidence: 0.93,
        bounding_box: { x: 10, y: 20, w: 100, h: 100 },
        nutrition: { calories_kcal: 266, protein_g: 11, fat_g: 10, carbs_g: 33 },
      },
    ],
    image_flags: { low_lighting: false, low_resolution: false, single_item_fallback: false },
    model_version: 'v0.4.0-detection+classification+rag',
    nutrition_database_status: 'rag_enabled_usda_ifct',
  }),
  resolveFoodNutrition: async ({ label }) => ({
    nutrition: { display_name: label, calories_kcal: 310, retrieval_method: 'exact' },
    usedRag: true,
  }),
  ...overrides,
});

test('POST /api/analyze accepts "image" field, forces MIME-safe extension, sets nosniff, and supports feedback on past meals', async () => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'nutrivision-uploads-'));
  const mealStore = createInMemoryMealStore();
  const app = createApp({
    mealStore,
    inferenceClient: makeStubInferenceClient(),
    uploadsDir: tmpUploads,
    getDBStatus: () => ({ connected: false, provider: 'in-memory-fallback' }),
  });

  const srv = await startTestServer(app);
  try {
    const form = new FormData();
    // Attempt .html extension with image/jpeg MIME — server must force .jpg
    form.append('image', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'evil.html');

    const analyzeRes = await fetch(`${srv.baseUrl}/api/analyze`, { method: 'POST', body: form });
    assert.equal(analyzeRes.status, 200);
    const analyzeBody = await analyzeRes.json();
    assert.ok(analyzeBody.meal_id);
    assert.ok(analyzeBody.image_url.endsWith('.jpg'), `expected .jpg extension, got ${analyzeBody.image_url}`);

    // Uploaded asset is served with X-Content-Type-Options: nosniff
    const assetRes = await fetch(`${srv.baseUrl}${analyzeBody.image_url}`);
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get('x-content-type-options'), 'nosniff');

    // Past meals endpoint returns canonical meal_id matching analyze response
    const mealsRes = await fetch(`${srv.baseUrl}/api/meals`);
    assert.equal(mealsRes.status, 200);
    const { meals } = await mealsRes.json();
    assert.equal(meals.length, 1);
    assert.equal(meals[0].meal_id, analyzeBody.meal_id);

    // Submitting feedback using meal_id from GET /api/meals persists correction
    const fbRes = await fetch(`${srv.baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        meal_id: meals[0].meal_id,
        food_id: 'item_1',
        original_label: 'Pizza',
        corrected_label: 'Neapolitan Pizza',
      }),
    });
    assert.equal(fbRes.status, 201);

    const singleRes = await fetch(`${srv.baseUrl}/api/meals/${meals[0].meal_id}`);
    assert.equal(singleRes.status, 200);
    const { meal } = await singleRes.json();
    assert.equal(meal.detections[0].user_corrected_label, 'Neapolitan Pizza');
    assert.equal(meal.detections[0].nutrition.calories_kcal, 310);
  } finally {
    await srv.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
});

test('POST /api/analyze returns 400 on unsupported MIME type instead of swallowing error', async () => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'nutrivision-uploads-'));
  const app = createApp({
    mealStore: createInMemoryMealStore(),
    inferenceClient: makeStubInferenceClient(),
    uploadsDir: tmpUploads,
    getDBStatus: () => ({ connected: false, provider: 'in-memory-fallback' }),
  });

  const srv = await startTestServer(app);
  try {
    const form = new FormData();
    form.append('meal_image', new Blob(['<html>bad</html>'], { type: 'text/html' }), 'x.html');

    const res = await fetch(`${srv.baseUrl}/api/analyze`, { method: 'POST', body: form });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /unsupported file format/i);
  } finally {
    await srv.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
});

test('POST /api/analyze unlinks uploaded file when inference fails', async () => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'nutrivision-uploads-'));
  const app = createApp({
    mealStore: createInMemoryMealStore(),
    inferenceClient: makeStubInferenceClient({
      analyzeMealImage: async () => {
        const err = new Error('Inference down');
        err.response = { status: 503, data: { detail: 'Models not loaded' } };
        throw err;
      },
    }),
    uploadsDir: tmpUploads,
    getDBStatus: () => ({ connected: false, provider: 'in-memory-fallback' }),
  });

  const srv = await startTestServer(app);
  try {
    const form = new FormData();
    form.append('meal_image', new Blob([Buffer.from([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'a.jpg');

    const res = await fetch(`${srv.baseUrl}/api/analyze`, { method: 'POST', body: form });
    assert.equal(res.status, 503);
    assert.deepEqual(fs.readdirSync(tmpUploads), []);
  } finally {
    await srv.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
});

test('POST /api/analyze returns 503 with actionable message on ECONNREFUSED and cleans up upload', async () => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'nutrivision-uploads-'));
  const app = createApp({
    mealStore: createInMemoryMealStore(),
    inferenceClient: makeStubInferenceClient({
      analyzeMealImage: async () => {
        const err = new Error('connect ECONNREFUSED 127.0.0.1:8000');
        err.code = 'ECONNREFUSED';
        throw err;
      },
    }),
    uploadsDir: tmpUploads,
    getDBStatus: () => ({ connected: false, provider: 'in-memory-fallback' }),
  });

  const srv = await startTestServer(app);
  try {
    const form = new FormData();
    form.append('meal_image', new Blob([Buffer.from([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'meal.jpg');

    const res = await fetch(`${srv.baseUrl}/api/analyze`, { method: 'POST', body: form });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.error, 'Inference service unreachable');
    assert.match(body.detail, /inference service/i);
    assert.deepEqual(fs.readdirSync(tmpUploads), []);
  } finally {
    await srv.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
});
