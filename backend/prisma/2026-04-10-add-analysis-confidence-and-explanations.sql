ALTER TABLE analysis_results
  ADD COLUMN analysis_confidence DOUBLE NULL AFTER risk_score,
  ADD COLUMN user_explanation TEXT NULL AFTER confidence_note,
  ADD COLUMN internal_explanation TEXT NULL AFTER user_explanation;
