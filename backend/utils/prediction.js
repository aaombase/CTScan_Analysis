export function validatePredictionPayload(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Prediction service returned an invalid response.");
  }

  if (typeof data.predicted_class !== "string" || !data.predicted_class.trim()) {
    throw new Error("Prediction service response is missing predicted_class.");
  }

  if (!Number.isFinite(data.confidence) || data.confidence < 0 || data.confidence > 1) {
    throw new Error("Prediction service returned an invalid confidence value.");
  }

  if (!data.probabilities || typeof data.probabilities !== "object" || Array.isArray(data.probabilities)) {
    throw new Error("Prediction service response is missing class probabilities.");
  }

  const probabilityEntries = Object.entries(data.probabilities);
  if (probabilityEntries.length === 0 || probabilityEntries.some(
    ([, value]) => !Number.isFinite(value) || value < 0 || value > 1
  )) {
    throw new Error("Prediction service returned invalid class probabilities.");
  }

  if (!Object.hasOwn(data.probabilities, data.predicted_class)) {
    throw new Error("Predicted class is not present in the probability map.");
  }

  if (!Number.isFinite(data.processing_time_ms) || data.processing_time_ms < 0) {
    throw new Error("Prediction service returned an invalid processing time.");
  }

  return data;
}
