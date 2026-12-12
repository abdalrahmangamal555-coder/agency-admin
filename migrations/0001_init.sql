-- Agency Admin: initial schema (Cloudflare D1 / SQLite)
-- IDs are TEXT UUIDs. Timestamps are ISO-8601 strings. Enums are enforced with CHECK constraints.

CREATE TABLE Client (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  channelUrl TEXT,
  youtubeChannelId TEXT,
  channelThumbnail TEXT,
  channelSummary TEXT,
  offers TEXT,
  contentStrategy TEXT,
  planType TEXT NOT NULL DEFAULT 'TEAM_ONLY' CHECK (planType IN ('TEAM_ONLY','PERSONAL_INVOLVED','CUSTOM')),
  customPlanLabel TEXT,
  setupFee REAL NOT NULL DEFAULT 30000,
  monthlyFee REAL NOT NULL DEFAULT 0,
  startDate TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','CHURNED')),
  discordServerId TEXT,
  googleAccountEmail TEXT,
  notes TEXT,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updatedAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE Payment (
  id TEXT PRIMARY KEY,
  clientId TEXT NOT NULL REFERENCES Client(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('SETUP','MONTHLY')),
  dueDate TEXT NOT NULL,
  paidDate TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','OVERDUE')),
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_payment_client ON Payment(clientId);
CREATE INDEX idx_payment_due ON Payment(dueDate);

CREATE TABLE TeamMember (
  id TEXT PRIMARY KEY,
  clientId TEXT REFERENCES Client(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('CHANNEL_MANAGER','SHORT_FORM_EDITOR','LONG_FORM_EDITOR','THUMBNAIL_DESIGNER')),
  name TEXT NOT NULL,
  cost REAL NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_team_client ON TeamMember(clientId);

CREATE TABLE ClientProgress (
  id TEXT PRIMARY KEY,
  clientId TEXT NOT NULL REFERENCES Client(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('WAITING_FOR_FOOTAGE','FILMING','EDITING_SHORT_FORM','EDITING_LONG_FORM','DESIGNING_THUMBNAIL','IN_REVIEW','UPLOADING','PUBLISHED')),
  source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL','AI_DISCORD')),
  notes TEXT,
  updatedAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_progress_client ON ClientProgress(clientId, updatedAt);

CREATE TABLE AnalyticsSnapshot (
  id TEXT PRIMARY KEY,
  clientId TEXT NOT NULL REFERENCES Client(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  views INTEGER,
  subscribers INTEGER,
  watchHours REAL,
  impressionsCTR REAL,
  topVideos TEXT, -- JSON
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_analytics_client ON AnalyticsSnapshot(clientId, date);

CREATE TABLE IdeationThread (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  clientId TEXT REFERENCES Client(id) ON DELETE SET NULL,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IdeationMessage (
  id TEXT PRIMARY KEY,
  threadId TEXT NOT NULL REFERENCES IdeationThread(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  timestamp TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_ideation_msg_thread ON IdeationMessage(threadId, timestamp);

CREATE TABLE ThumbnailSession (
  id TEXT PRIMARY KEY,
  clientId TEXT REFERENCES Client(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE ThumbnailMessage (
  id TEXT PRIMARY KEY,
  sessionId TEXT NOT NULL REFERENCES ThumbnailSession(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  imageUrl TEXT,
  rating INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  timestamp TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_thumb_msg_session ON ThumbnailMessage(sessionId, timestamp);

-- Replaces the old local training .txt files.
-- Very large inputs (> ~1 MB) are stored in R2; userInputKey then points to the object.
CREATE TABLE KnowledgeEntry (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('THUMBNAIL_GLOBAL','VIDEO_GLOBAL','CLIENT_TITLES','CLIENT_IDEAS')),
  clientId TEXT REFERENCES Client(id) ON DELETE CASCADE,
  userInput TEXT,
  userInputKey TEXT,
  learnedPrinciple TEXT,
  timestamp TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_knowledge_scope ON KnowledgeEntry(scope, clientId, timestamp);

CREATE TABLE Lead (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  channelUrl TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'TO_CONTACT' CHECK (status IN ('TO_CONTACT','CONTACTED','IN_TALKS','CLOSED','LOST')),
  upfrontCash REAL NOT NULL DEFAULT 0,
  monthlyRecurring REAL NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE AppSetting (
  key TEXT PRIMARY KEY,
  value TEXT,
  updatedAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Forward-compatible tables used by later steps (auth, dashboard objectives, cached client suggestions).
CREATE TABLE User (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  passwordHash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('OWNER','ADMIN','MEMBER')),
  lastLoginAt TEXT,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE Session (
  id TEXT PRIMARY KEY,
  userId TEXT REFERENCES User(id) ON DELETE CASCADE,
  isSuperAdmin INTEGER NOT NULL DEFAULT 0,
  expiresAt TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE DailyObjective (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  clientId TEXT REFERENCES Client(id) ON DELETE CASCADE,
  done INTEGER NOT NULL DEFAULT 0,
  sortOrder INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE ClientSuggestion (
  id TEXT PRIMARY KEY,
  clientId TEXT NOT NULL REFERENCES Client(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('TITLES','IDEAS')),
  payload TEXT NOT NULL, -- JSON
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (clientId, kind)
);
