-- Prompt 3: track when a client churned so MRR history is accurate
ALTER TABLE Client ADD COLUMN churnedAt TEXT;
