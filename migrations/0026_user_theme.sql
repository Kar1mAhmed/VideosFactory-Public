-- The dashboard's colour theme for each person: light, dark or system (follow the device).
ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT 'system';
