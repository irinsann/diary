-- 0002_media_public_url.sql: Support external image host URLs (e.g. cf-pics / R2 CDN)

ALTER TABLE media ADD COLUMN public_url TEXT;
