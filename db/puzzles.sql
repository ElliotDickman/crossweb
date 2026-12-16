CREATE SCHEMA IF NOT EXISTS crossweb;
REVOKE ALL ON SCHEMA crossweb FROM PUBLIC;

CREATE TABLE IF NOT EXISTS crossweb.puzzles (
  owner_id uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  modified timestamptz NOT NULL DEFAULT now(),
  puzzle jsonb NOT NULL,
  PRIMARY KEY (owner_id, id)
);
REVOKE ALL ON crossweb.puzzles FROM PUBLIC;
CREATE INDEX IF NOT EXISTS puzzles_modified ON crossweb.puzzles (owner_id, modified DESC);
