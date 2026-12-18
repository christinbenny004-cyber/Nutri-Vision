const {
  createInferenceClient,
  lookupStaticNutrition,
  loadStaticNutritionTable,
  resolveBaseUrl,
} = require('./inferenceClient');

const defaultClient = createInferenceClient();
const defaultTable = loadStaticNutritionTable();

const fetchFoodDetails = (label, alternatives = [], context = null) =>
  defaultClient.resolveFoodNutrition({ label, alternatives, context });

const getRagExtractUrl = () =>
  process.env.RAG_SERVICE_URL || `${resolveBaseUrl()}/extract-food-details`;

module.exports = {
  fetchFoodDetails,
  lookupStaticNutrition: (label) => lookupStaticNutrition(label, defaultTable),
  getRagExtractUrl,
};
