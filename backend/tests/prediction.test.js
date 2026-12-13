import test from "node:test";
import assert from "node:assert/strict";
import { validatePredictionPayload } from "../utils/prediction.js";

const validPrediction = () => ({
  predicted_class: "Bleeding",
  confidence: 0.91,
  probabilities: { Normal: 0.02, Bleeding: 0.91, Ischemia: 0.07 },
  processing_time_ms: 125.4,
});

test("accepts a valid model prediction", () => {
  assert.equal(validatePredictionPayload(validPrediction()).predicted_class, "Bleeding");
});

test("rejects an empty or malformed service response", () => {
  assert.throws(() => validatePredictionPayload(null), /invalid response/i);
  assert.throws(() => validatePredictionPayload({}), /predicted_class/i);
});

test("rejects confidence values outside the probability range", () => {
  const payload = validPrediction();
  payload.confidence = 1.4;
  assert.throws(() => validatePredictionPayload(payload), /confidence/i);
});

test("rejects invalid class probabilities", () => {
  const payload = validPrediction();
  payload.probabilities.Bleeding = Number.NaN;
  assert.throws(() => validatePredictionPayload(payload), /probabilities/i);
});

test("requires the predicted class to be represented in probabilities", () => {
  const payload = validPrediction();
  payload.predicted_class = "Other";
  assert.throws(() => validatePredictionPayload(payload), /probability map/i);
});

test("rejects missing or negative processing time", () => {
  const payload = validPrediction();
  payload.processing_time_ms = -1;
  assert.throws(() => validatePredictionPayload(payload), /processing time/i);
});
