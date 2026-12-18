const express = require('express');

const createMealsRouter = ({ mealStore }) => {
  const router = express.Router();

  router.get('/', async (_req, res) => {
    try {
      const result = await mealStore.listMeals(20);
      return res.json(result);
    } catch (err) {
      console.error('[Meals Error]', err.message);
      return res.status(500).json({ error: 'Failed to fetch meals' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const meal = await mealStore.getMeal(req.params.id);
      if (!meal) {
        return res.status(404).json({ error: 'Meal not found' });
      }
      return res.json({ meal });
    } catch (err) {
      console.error('[Meal Fetch Error]', err.message);
      return res.status(500).json({ error: 'Failed to fetch meal' });
    }
  });

  return router;
};

module.exports = { createMealsRouter };
