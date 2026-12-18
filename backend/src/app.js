const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const requestLogger = require('./middleware/logger');
const { createUpload } = require('./middleware/upload');
const { createAnalyzeRouter } = require('./routes/analyze');
const { createFeedbackRouter } = require('./routes/feedback');
const { createMealsRouter } = require('./routes/meals');
const { createInMemoryMealStore } = require('./services/mealStore');
const { createInferenceClient } = require('./services/inferenceClient');
const { getDBStatus: defaultGetDBStatus } = require('./config/db');

const createApp = ({
  mealStore = createInMemoryMealStore(),
  inferenceClient = createInferenceClient(),
  uploadsDir = path.join(__dirname, '..', 'uploads'),
  getDBStatus = defaultGetDBStatus,
  port = process.env.PORT || 5000,
} = {}) => {
  const app = express();

  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const upload = createUpload(uploadsDir);

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(requestLogger);

  app.use(
    '/uploads',
    express.static(uploadsDir, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
      },
    })
  );

  app.use('/api/analyze', createAnalyzeRouter({ mealStore, inferenceClient, upload }));
  app.use('/api/feedback', createFeedbackRouter({ mealStore, inferenceClient }));
  app.use('/api/meals', createMealsRouter({ mealStore }));

  app.get('/api/health', async (_req, res) => {
    const pythonStatus = await inferenceClient.checkHealth();
    const dbStatus = getDBStatus();

    res.json({
      status: 'ok',
      service: 'nutrivision-backend',
      port,
      database: dbStatus,
      inference_service: pythonStatus,
      timestamp: new Date().toISOString(),
    });
  });

  app.use((err, _req, res, _next) => {
    console.error('[Unhandled Error]', err.stack || err.message);
    res.status(err.status || 500).json({
      error: err.message || 'Internal Server Error',
    });
  });

  return app;
};

module.exports = { createApp };
