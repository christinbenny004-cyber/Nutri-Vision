import React from 'react';
import { Database } from 'lucide-react';

export default function NutritionNotice() {
  return (
    <div className="nutrition-banner">
      <Database size={18} style={{ flexShrink: 0, color: 'var(--color-dark-olive)' }} />
      <div>
        <strong>Nutrition Database Integration:</strong> Complete USDA FoodData Central and IFCT 2017 reference database loaded for all 118 food categories. All calories, protein, carbohydrates, and fat values are verified per 100g.
      </div>
    </div>
  );
}
