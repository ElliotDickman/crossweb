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

-- One published revision per puzzle. Removing the original also disables the link.
CREATE TABLE IF NOT EXISTS crossweb.shares (
  owner_id uuid NOT NULL,
  puzzle_id uuid NOT NULL,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  revision integer NOT NULL,
  snapshot jsonb NOT NULL,
  PRIMARY KEY (owner_id, puzzle_id),
  FOREIGN KEY (owner_id, puzzle_id) REFERENCES crossweb.puzzles(owner_id, id) ON DELETE CASCADE
);
REVOKE ALL ON crossweb.shares FROM PUBLIC;
