-- Módulos trips y files.
--
-- Dos reglas para todas las tablas de un viaje:
--   1. Cuelgan directamente de trip (ON DELETE CASCADE), aunque también cuelguen de otra. PostgreSQL
--      comprueba las claves NO ACTION hacia trip_member antes de llegar al segundo nivel de la
--      cascada: con el primero ya no queda nadie que cite al integrante.
--   2. SET NULL lleva siempre la lista de columnas. Sin ella anularía también trip_id.

CREATE TABLE trip (
  id             uuid PRIMARY KEY,
  version        integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  title          text NOT NULL CHECK (title ~ '\S' AND char_length(title) <= 200),
  start_date     date,
  end_date       date,
  members_min    smallint NOT NULL,
  members_max    smallint NOT NULL,
  base_currency  currency_code NOT NULL,
  goal_scope     text CHECK (goal_scope IN ('person', 'group')),
  goal_minor     amount_minor CHECK (goal_minor > 0),
  goal_currency  currency_code,
  cover_file_id  uuid,
  fields_config  jsonb NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  created_by     uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by     uuid REFERENCES user_account ON DELETE SET NULL,
  CHECK (end_date >= start_date),
  CHECK (1 <= members_min AND members_min <= members_max AND members_max <= 99),
  CHECK (num_nulls(goal_scope, goal_minor, goal_currency) IN (0, 3)),
  -- Exactamente los seis campos, cada uno con uno de los dos valores.
  CONSTRAINT trip_fields_config_check CHECK (
    jsonb_typeof(fields_config) = 'object'
    AND fields_config - ARRAY['birthDate', 'document', 'city', 'country', 'phone', 'email'] = '{}'
    AND coalesce(fields_config ->> 'birthDate' IN ('optional', 'required'), false)
    AND coalesce(fields_config ->> 'document' IN ('optional', 'required'), false)
    AND coalesce(fields_config ->> 'city' IN ('optional', 'required'), false)
    AND coalesce(fields_config ->> 'country' IN ('optional', 'required'), false)
    AND coalesce(fields_config ->> 'phone' IN ('optional', 'required'), false)
    AND coalesce(fields_config ->> 'email' IN ('optional', 'required'), false))
);

CREATE TABLE file_object (
  trip_id      uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id           uuid NOT NULL,
  purpose      text NOT NULL
               CHECK (purpose IN ('cover', 'experience-photo', 'booking-receipt', 'payment-receipt')),
  mime_type    text NOT NULL
               CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes   integer NOT NULL CHECK (size_bytes BETWEEN 0 AND 15728640),
  sha256       sha256_hash,
  object_key   text NOT NULL UNIQUE, -- aleatoria: nunca uuidv7()
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'rejected')),
  uploaded_by  uuid REFERENCES user_account ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  verified_at  timestamptz,
  PRIMARY KEY (trip_id, id),
  CHECK (status <> 'ready' OR verified_at IS NOT NULL)
);
CREATE INDEX ON file_object (uploaded_by); -- espacio que ocupa cada cuenta

ALTER TABLE trip ADD CONSTRAINT trip_cover_file_fkey
  FOREIGN KEY (id, cover_file_id) REFERENCES file_object (trip_id, id) ON DELETE SET NULL (cover_file_id);
CREATE UNIQUE INDEX trip_cover_file_key ON trip (cover_file_id) WHERE cover_file_id IS NOT NULL;

-- Sin FK: sobrevive al viaje para poder borrar sus objetos.
CREATE TABLE file_deletion (
  object_key    text PRIMARY KEY,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  delete_after  timestamptz NOT NULL,
  attempts      integer NOT NULL DEFAULT 0 CHECK (attempts >= 0)
);
CREATE INDEX ON file_deletion (delete_after);

CREATE TABLE trip_origin (
  trip_id         uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id              uuid NOT NULL,
  position        integer NOT NULL CHECK (position >= 0),
  name            text NOT NULL CHECK (name ~ '\S' AND char_length(name) <= 200),
  name_key        text NOT NULL,
  country_name    text NOT NULL DEFAULT '' CHECK (char_length(country_name) <= 200),
  lat             double precision CHECK (lat BETWEEN -90 AND 90),
  lon             double precision CHECK (lon BETWEEN -180 AND 180),
  join_stop_id    uuid, -- referencia blanda
  leave_stop_id   uuid, -- referencia blanda
  arrival_mode    transport_mode,
  departure_mode  transport_mode,
  PRIMARY KEY (trip_id, id),
  UNIQUE (trip_id, name_key),
  UNIQUE (trip_id, position) DEFERRABLE,
  CHECK ((lat IS NULL) = (lon IS NULL))
);

CREATE TABLE trip_member (
  trip_id         uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id              uuid NOT NULL,
  position        integer NOT NULL CHECK (position >= 0),
  name            text NOT NULL CHECK (name ~ '\S' AND char_length(name) <= 200),
  role            text NOT NULL CHECK (role IN ('organizer', 'traveler', 'partner', 'guest')), -- no autoriza
  status          text NOT NULL CHECK (status IN ('confirmed', 'pending', 'inactive')),
  color           hex_color NOT NULL,
  lives_in        text NOT NULL CHECK (lives_in IN ('none', 'origin', 'destination')),
  origin_id       uuid,
  join_stop_id    uuid, -- referencia blanda
  leave_stop_id   uuid, -- referencia blanda
  arrival_mode    transport_mode,
  departure_mode  transport_mode,
  return_to       text NOT NULL DEFAULT '' CHECK (char_length(return_to) <= 2000),
  PRIMARY KEY (trip_id, id),
  UNIQUE (trip_id, position),
  FOREIGN KEY (trip_id, origin_id) REFERENCES trip_origin (trip_id, id),
  CHECK ((lives_in = 'origin') = (origin_id IS NOT NULL))
);

-- PII. Borrar la ficha vacía las columnas y conserva la fila, para que la versión no retroceda.
CREATE TABLE member_personal_data (
  trip_id     uuid NOT NULL,
  member_id   uuid NOT NULL,
  version     integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  birth_date  date,
  document    text CHECK (char_length(document) <= 200),
  city        text CHECK (char_length(city) <= 200),
  country     text CHECK (char_length(country) <= 200),
  phone       text CHECK (char_length(phone) <= 200),
  email       text CHECK (char_length(email) <= 254),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by  uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, member_id),
  FOREIGN KEY (trip_id, member_id) REFERENCES trip_member ON DELETE CASCADE
);

CREATE TABLE trip_group (
  trip_id   uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id        uuid NOT NULL,
  position  integer NOT NULL CHECK (position >= 0),
  name      text NOT NULL CHECK (name ~ '\S' AND char_length(name) <= 200),
  types     text[] NOT NULL
            CHECK (cardinality(types) >= 1 AND types <@ ARRAY['couple', 'family', 'room', 'friends', 'group']),
  PRIMARY KEY (trip_id, id),
  UNIQUE (trip_id, position) DEFERRABLE
);

CREATE TABLE trip_group_member (
  trip_id    uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  group_id   uuid NOT NULL,
  member_id  uuid NOT NULL,
  position   integer NOT NULL CHECK (position >= 0),
  PRIMARY KEY (trip_id, group_id, member_id),
  UNIQUE (trip_id, group_id, position) DEFERRABLE,
  FOREIGN KEY (trip_id, group_id) REFERENCES trip_group ON DELETE CASCADE,
  -- NO ACTION: el caso de uso saca antes a la persona del grupo, y lo borra si queda vacío.
  FOREIGN KEY (trip_id, member_id) REFERENCES trip_member
);
CREATE INDEX ON trip_group_member (trip_id, member_id);
