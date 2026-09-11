const mongoose = require('mongoose');

const FeedbackSchema = new mongoose.Schema(
  {
    meal_id: { type: String, required: true },
    food_id: { type: String, required: true },
    original_label: { type: String, required: true },
    corrected_label: { type: String, required: true },
    is_alternative_selected: { type: Boolean, default: false },
    notes: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Feedback', FeedbackSchema);
