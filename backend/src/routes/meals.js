const express = require('express');
const router = express.Router();
const Meal = require('../models/Meal');
const { getDBStatus } = require('../config/db');
const { fallbackMeals } = require('./analyze');

// GET /api/meals - Retrieve recent meal analyses
router.get('/', async (req, res) => {
  const dbStatus = getDBStatus();
  if (dbStatus.connected) {
    try {
      const meals = await Meal.find().sort({ createdAt: -1 }).limit(20);
      return res.json({ meals, source: 'mongodb' });
    } catch (err) {
      console.error('[Meals Error]', err.message);
      return res.status(500).json({ error: 'Failed to fetch meals' });
    }
  }

  return res.json({
    meals: fallbackMeals.slice(0, 20),
    source: 'in-memory-fallback',
  });
});

// GET /api/meals/:id - Retrieve single meal analysis
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  const dbStatus = getDBStatus();

  if (dbStatus.connected && id.length === 24) {
    try {
      const meal = await Meal.findById(id);
      if (!meal) {
        return res.status(404).json({ error: 'Meal not found' });
      }
      return res.json({ meal });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to fetch meal' });
    }
  }

  const meal = fallbackMeals.find((m) => m._id === id);
  if (!meal) {
    return res.status(404).json({ error: 'Meal not found' });
  }
  return res.json({ meal });
});

module.exports = router;
