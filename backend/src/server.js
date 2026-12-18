const path = require('path');
const dotenv = require('dotenv');

// Load backend/.env first, then fall back to repo-root .env for any unset vars
dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const { connectDB, getDBStatus } = require('./config/db');
const Meal = require('./models/Meal');
const Feedback = require('./models/Feedback');
const { createInMemoryMealStore, createMongoMealStore } = require('./services/mealStore');
const { createInferenceClient } = require('./services/inferenceClient');
const { createApp } = require('./app');

const PORT = process.env.PORT || 5000;
const uploadsDir = path.join(__dirname, '..', 'uploads');

connectDB().finally(() => {
  const dbStatus = getDBStatus();
  const mealStore = dbStatus.connected
    ? createMongoMealStore({ MealModel: Meal, FeedbackModel: Feedback })
    : createInMemoryMealStore();

  const inferenceClient = createInferenceClient();
  const app = createApp({
    mealStore,
    inferenceClient,
    uploadsDir,
    getDBStatus,
    port: PORT,
  });

  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(` NutriVision Backend API running on port ${PORT}`);
    console.log(` Persistence       : ${mealStore.provider}`);
    console.log(` Uploads directory : ${uploadsDir}`);
    console.log(` Inference URL     : ${process.env.INFERENCE_SERVICE_URL || 'http://127.0.0.1:8000/infer'}`);
    console.log(`====================================================`);
  });
});
