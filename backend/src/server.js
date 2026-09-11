const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
require('dotenv').config();

const { connectDB, getDBStatus } = require('./config/db');
const requestLogger = require('./middleware/logger');
const analyzeRoutes = require('./routes/analyze');
const feedbackRoutes = require('./routes/feedback');
const mealsRoutes = require('./routes/meals');

const app = express();
const PORT = process.env.PORT || 5000;

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// Serve uploaded meal images statically
app.use('/uploads', express.static(uploadsDir));

// API Routes
app.use('/api/analyze', analyzeRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/meals', mealsRoutes);

// Health check endpoint
app.get('/api/health', async (req, res) => {
  const inferenceRaw = process.env.INFERENCE_SERVICE_URL || 'http://127.0.0.1:8000/infer';
  const inferenceBase = inferenceRaw.replace(/\/infer\/?$/, '');
  const pythonHealthUrl = `${inferenceBase}/health`;
  let pythonStatus = 'unreachable';

  try {
    const pyRes = await axios.get(pythonHealthUrl, { timeout: 3000 });
    pythonStatus = pyRes.data?.status === 'healthy' ? 'healthy' : 'degraded';
  } catch (err) {
    pythonStatus = 'unreachable';
  }

  const dbStatus = getDBStatus();

  res.json({
    status: 'ok',
    service: 'nutrivision-backend',
    port: PORT,
    database: dbStatus,
    inference_service: pythonStatus,
    timestamp: new Date().toISOString(),
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('[Unhandled Error]', err.stack || err.message);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
  });
});

// Initialize database and start listening
connectDB().finally(() => {
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(` NutriVision Backend API running on port ${PORT}`);
    console.log(` Uploads directory : ${uploadsDir}`);
    console.log(` Inference URL     : ${process.env.INFERENCE_SERVICE_URL || 'http://127.0.0.1:8000/infer'}`);
    console.log(`====================================================`);
  });
});
