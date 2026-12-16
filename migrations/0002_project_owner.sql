-- A project has an owner: the person responsible for the channel. It starts as
-- whoever created the project and can be reassigned in the project's settings.
-- created_by stays as the record of who (a person or a Claude token) made it.
ALTER TABLE projects ADD COLUMN owner_id TEXT;
UPDATE projects SET owner_id = created_by WHERE created_by IN (SELECT id FROM users);
CREATE INDEX idx_projects_owner ON projects (owner_id);
