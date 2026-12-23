-- Módulos agenda, activity, tripimport, geocoding, audit y platform.

CREATE TABLE agenda_entry (
  trip_id     uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id          uuid NOT NULL,
  version     integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  date        date NOT NULL,
  time        time,
  type        text NOT NULL CHECK (type IN ('activity', 'food', 'lodging', 'transport', 'note')),
  title       text NOT NULL CHECK (title ~ '\S' AND char_length(title) <= 200),
  location    text NOT NULL DEFAULT '' CHECK (char_length(location) <= 2000),
  notes       text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 10000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by  uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, id)
);
CREATE INDEX ON agenda_entry (trip_id, date);

CREATE TABLE experience (
  trip_id        uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  item_key       text NOT NULL CHECK (char_length(item_key) BETWEEN 1 AND 200), -- referencia blanda
  version        integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  done           boolean NOT NULL DEFAULT false,
  rating         smallint CHECK (rating BETWEEN 1 AND 5),
  review         text NOT NULL DEFAULT '' CHECK (char_length(review) <= 10000),
  photo_file_id  uuid,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  created_by     uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by     uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, item_key),
  FOREIGN KEY (trip_id, photo_file_id) REFERENCES file_object ON DELETE SET NULL (photo_file_id)
);
CREATE UNIQUE INDEX experience_photo_file_key
  ON experience (trip_id, photo_file_id) WHERE photo_file_id IS NOT NULL;

-- Bitácora del grupo. Cita a los integrantes por id, nunca por nombre. Se recorta a 50.
CREATE TABLE activity_log (
  trip_id        uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id             uuid NOT NULL,
  at             timestamptz NOT NULL DEFAULT now(),
  category       text NOT NULL
                 CHECK (category IN ('route', 'budget', 'member', 'trip', 'booking', 'agenda', 'balance')),
  text           text NOT NULL CHECK (char_length(text) <= 2000),
  actor_user_id  uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, id)
);
CREATE INDEX ON activity_log (trip_id, at DESC);

CREATE TABLE trip_import (
  user_id          uuid NOT NULL REFERENCES user_account ON DELETE CASCADE,
  trip_id          uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  idempotency_key  uuid NOT NULL,
  payload_sha256   sha256_hash NOT NULL,
  bundle_version   integer NOT NULL CHECK (bundle_version >= 1),
  status           text NOT NULL CHECK (status IN ('awaiting_files', 'completed')),
  counts           jsonb NOT NULL CHECK (jsonb_typeof(counts) = 'object'),
  notices          jsonb NOT NULL CHECK (jsonb_typeof(notices) = 'array'), -- sin PII
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, trip_id)
);
CREATE INDEX ON trip_import (trip_id);

-- Guarda el hash de la consulta: ni el texto ni quién buscó.
CREATE TABLE geocode_cache (
  query_key   sha256_hash PRIMARY KEY,
  results     jsonb NOT NULL CHECK (jsonb_typeof(results) = 'array'),
  fetched_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX ON geocode_cache (expires_at);

-- No guarda la respuesta, que podría llevar PII.
CREATE TABLE idempotency_key (
  user_id           uuid NOT NULL REFERENCES user_account ON DELETE CASCADE,
  key               uuid NOT NULL,
  operation         text NOT NULL CHECK (char_length(operation) <= 100),
  request_sha256    sha256_hash NOT NULL,
  resource_id       uuid,
  resource_version  integer CHECK (resource_version >= 1),
  expires_at        timestamptz NOT NULL,
  PRIMARY KEY (user_id, key)
);
CREATE INDEX ON idempotency_key (expires_at);

-- Sin FK ni PII, y solo inserción: el permiso está en V8. Los formatos cerrados evitan textos libres.
CREATE TABLE security_audit_event (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  at              timestamptz NOT NULL DEFAULT now(),
  actor_user_id   uuid,
  trip_id         uuid,
  action          text NOT NULL CHECK (action ~ '^[a-z][a-z0-9_]{0,59}$'),
  outcome         text NOT NULL CHECK (outcome ~ '^[a-z][a-z0-9_]{0,59}$'),
  target_id       uuid,
  correlation_id  uuid
);
CREATE INDEX ON security_audit_event (trip_id, at);
CREATE INDEX ON security_audit_event (actor_user_id, at);

-- Lo que hay que volver a borrar tras una restauración (06, §5). Sin FK ni PII.
CREATE TABLE removal_log (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  kind            text NOT NULL
                  CHECK (kind IN ('account_deleted', 'trip_deleted', 'personal_data_deleted',
                                  'membership_removed', 'role_lowered', 'member_unlinked')),
  trip_id         uuid,
  user_id         uuid,
  member_id       uuid,
  resulting_role  text CHECK (resulting_role IN ('editor', 'viewer')),
  occurred_at     timestamptz NOT NULL DEFAULT now(),
  sent_at         timestamptz,
  attempts        integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  CHECK ((kind = 'role_lowered') = (resulting_role IS NOT NULL))
);
CREATE INDEX ON removal_log (occurred_at);
