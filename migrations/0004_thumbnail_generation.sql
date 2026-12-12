-- Prompt 5: image generation state on thumbnail messages
ALTER TABLE ThumbnailMessage ADD COLUMN genPrompt TEXT;      -- optimized nano-banana-pro prompt
ALTER TABLE ThumbnailMessage ADD COLUMN genStatus TEXT;      -- pending | completed | failed
ALTER TABLE ThumbnailMessage ADD COLUMN genRequestId TEXT;   -- Higgsfield request id
ALTER TABLE ThumbnailMessage ADD COLUMN genError TEXT;
ALTER TABLE ThumbnailMessage ADD COLUMN variantGroup TEXT;   -- shared id for "Try 3 variations"
ALTER TABLE ThumbnailMessage ADD COLUMN parentId TEXT;       -- image this one was derived from
