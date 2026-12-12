-- Prompt 6: keep the AI's confirmation reply for each training exchange
ALTER TABLE KnowledgeEntry ADD COLUMN aiReply TEXT;
ALTER TABLE KnowledgeEntry ADD COLUMN inputSize INTEGER;
