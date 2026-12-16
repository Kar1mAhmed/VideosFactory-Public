-- A project's social media branding: channel name, handles, bio, description,
-- logo concept, colours, fonts and the logo/banner files (R2 keys under assets/).
-- Stored as one JSON object; see shared/branding.ts for its shape.
ALTER TABLE projects ADD COLUMN branding_json TEXT NOT NULL DEFAULT '{}';
