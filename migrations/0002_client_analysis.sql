-- Prompt 2: richer AI channel analysis stored on the client
ALTER TABLE Client ADD COLUMN contentStyle TEXT;
ALTER TABLE Client ADD COLUMN growthOpportunities TEXT;
ALTER TABLE Client ADD COLUMN strategyJson TEXT;      -- JSON: [{ bullet, reasoning }]
ALTER TABLE Client ADD COLUMN recentVideos TEXT;      -- JSON: Video[] (latest pull)
ALTER TABLE Client ADD COLUMN channelStats TEXT;      -- JSON: { subscribers, totalViews, videoCount }
ALTER TABLE Client ADD COLUMN analyzedAt TEXT;
ALTER TABLE Client ADD COLUMN analysisError TEXT;
