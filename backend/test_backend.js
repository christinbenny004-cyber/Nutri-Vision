const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:5000';
const SAMPLE_IMAGE_PATH = path.join(__dirname, '..', 'sample_meal.jpg');

async function testBackend() {
  console.log('====================================================');
  console.log(' NutriVision Node.js Backend End-to-End Test');
  console.log('====================================================\n');

  try {
    // 1. Health check
    console.log('1. Testing GET /api/health...');
    const healthRes = await axios.get(`${BACKEND_URL}/api/health`);
    console.log('   [SUCCESS] Health Status:', healthRes.data);

    // 2. Upload and analyze image
    console.log('\n2. Testing POST /api/analyze with sample_meal.jpg...');
    if (!fs.existsSync(SAMPLE_IMAGE_PATH)) {
      throw new Error(`Sample image not found at ${SAMPLE_IMAGE_PATH}`);
    }

    const form = new FormData();
    form.append('meal_image', fs.createReadStream(SAMPLE_IMAGE_PATH));

    const analyzeRes = await axios.post(`${BACKEND_URL}/api/analyze`, form, {
      headers: form.getHeaders(),
      timeout: 30000,
    });

    console.log('   [SUCCESS] Analyze response status:', analyzeRes.status);
    console.log('   Meal ID:', analyzeRes.data.meal_id);
    console.log('   Image URL:', analyzeRes.data.image_url);
    console.log('   Detections count:', analyzeRes.data.detections.length);
    console.log('   First detection:', JSON.stringify(analyzeRes.data.detections[0], null, 2));

    const firstDet = analyzeRes.data.detections[0];
    const mealId = analyzeRes.data.meal_id;

    // Verify no portion/weight fields
    if ('estimated_weight_g' in firstDet || 'weight_confidence_band' in firstDet) {
      throw new Error('Violation: estimated_weight_g or weight_confidence_band found in response');
    }

    // 3. Test feedback endpoint
    console.log('\n3. Testing POST /api/feedback...');
    const feedbackPayload = {
      meal_id: mealId,
      food_id: firstDet.food_id,
      original_label: firstDet.label,
      corrected_label: 'Cheeseburger Deluxe',
      is_alternative_selected: false,
      notes: 'Test user feedback verification',
    };

    const feedbackRes = await axios.post(`${BACKEND_URL}/api/feedback`, feedbackPayload);
    console.log('   [SUCCESS] Feedback response:', feedbackRes.data);

    // 4. Test meals history
    console.log('\n4. Testing GET /api/meals...');
    const mealsRes = await axios.get(`${BACKEND_URL}/api/meals`);
    console.log('   [SUCCESS] Meals count in history:', mealsRes.data.meals?.length, 'Storage source:', mealsRes.data.source);

    console.log('\n====================================================');
    console.log(' ALL BACKEND END-TO-END TESTS PASSED!');
    console.log('====================================================');
  } catch (error) {
    console.error('\n❌ Backend test failed:', error.response?.data || error.message);
    process.exit(1);
  }
}

testBackend();
