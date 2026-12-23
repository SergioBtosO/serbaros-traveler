-- Módulo access. Una cuenta o una invitación no son historial: no impiden quitar al integrante.

CREATE TABLE trip_membership (
  trip_id             uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES user_account,
  version             integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  role                text NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  member_id           uuid,
  proposed_member_id  uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  created_by          uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by          uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, user_id),
  UNIQUE (trip_id, member_id), -- una ficha, una cuenta
  FOREIGN KEY (trip_id, member_id) REFERENCES trip_member ON DELETE SET NULL (member_id),
  FOREIGN KEY (trip_id, proposed_member_id) REFERENCES trip_member ON DELETE SET NULL (proposed_member_id),
  CHECK (member_id IS NULL OR proposed_member_id IS NULL) -- vinculado o pendiente, nunca las dos cosas
);
CREATE INDEX ON trip_membership (user_id, trip_id);

CREATE TABLE trip_invitation (
  trip_id      uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id           uuid NOT NULL,
  version      integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  token_hash   sha256_hash NOT NULL UNIQUE, -- el token no se guarda
  role         text NOT NULL CHECK (role IN ('editor', 'viewer')),
  member_id    uuid,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  expires_at   timestamptz NOT NULL,
  accepted_by  uuid REFERENCES user_account ON DELETE SET NULL,
  accepted_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by   uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, id),
  FOREIGN KEY (trip_id, member_id) REFERENCES trip_member ON DELETE SET NULL (member_id),
  CHECK ((status = 'accepted') = (accepted_at IS NOT NULL)),
  CHECK (accepted_by IS NULL OR status = 'accepted')
);
CREATE INDEX ON trip_invitation (trip_id, created_by) WHERE status = 'pending';
