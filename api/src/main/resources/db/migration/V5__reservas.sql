-- Módulo bookings.

CREATE TABLE booking_gate (
  trip_id            uuid PRIMARY KEY REFERENCES trip ON DELETE CASCADE,
  version            integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  route_approved     boolean NOT NULL DEFAULT false,
  budget_approved    boolean NOT NULL DEFAULT false,
  members_confirmed  boolean NOT NULL DEFAULT false,
  approved           boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  created_by         uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by         uuid REFERENCES user_account ON DELETE SET NULL
);

CREATE TABLE booking_checklist_task (
  trip_id   uuid NOT NULL REFERENCES booking_gate ON DELETE CASCADE,
  id        text NOT NULL CHECK (id ~ '^[A-Za-z0-9_-]{1,60}$'), -- «chk_1»… se repite en todos los viajes
  position  integer NOT NULL CHECK (position >= 0),
  text      text NOT NULL CHECK (text ~ '\S' AND char_length(text) <= 120),
  done      boolean NOT NULL DEFAULT false,
  PRIMARY KEY (trip_id, id),
  UNIQUE (trip_id, position) DEFERRABLE
);

CREATE TABLE booking_item (
  trip_id              uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id                   uuid NOT NULL,
  version              integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  category             text NOT NULL
                       CHECK (category IN ('lodging', 'transport', 'activities', 'food', 'other')),
  direction            text NOT NULL DEFAULT 'expense' CHECK (direction IN ('expense', 'income')),
  title                text NOT NULL CHECK (title ~ '\S' AND char_length(title) <= 120),
  status               text NOT NULL CHECK (status IN ('pending', 'reserved', 'paid')),
  cost_minor           amount_minor NOT NULL CHECK (cost_minor >= 0),
  cost_currency        currency_code NOT NULL,
  payer_kind           text NOT NULL CHECK (payer_kind IN ('member', 'fund', 'none')),
  payer_member_id      uuid,
  participants_mode    text NOT NULL CHECK (participants_mode IN ('auto', 'manual')),
  split_kind           text NOT NULL CHECK (split_kind IN ('equal', 'shares', 'exact')),
  start_date           date,
  end_date             date,
  location             text NOT NULL DEFAULT '' CHECK (char_length(location) <= 2000),
  code                 text NOT NULL DEFAULT '' CHECK (char_length(code) <= 2000), -- localizador: sensible
  url                  text CHECK (url ~* '^https?://' AND char_length(url) <= 2000),
  notes                text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  source_key           text CHECK (char_length(source_key) <= 300),
  source_kind          text CHECK (source_kind IN ('lodging', 'leg')),
  source_route_id      uuid, -- referencias blandas: la partida sobrevive a su parada
  source_stop_id       uuid,
  source_from_stop_id  uuid,
  route_stop_ref       uuid,
  manually_edited      boolean NOT NULL DEFAULT false,
  -- Sin tasa aplicada significa «legacy-2026-11», no la tasa actual del viaje.
  rate_table_version   text CHECK (char_length(rate_table_version) BETWEEN 1 AND 60),
  rate_from            currency_code,
  rate_to              currency_code,
  rate_num             rate_part,
  rate_den             rate_part,
  receipt_file_id      uuid,
  receipt_name         text NOT NULL DEFAULT '' CHECK (char_length(receipt_name) <= 200),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  created_by           uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by           uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, id),
  FOREIGN KEY (trip_id, payer_member_id) REFERENCES trip_member,
  FOREIGN KEY (trip_id, receipt_file_id) REFERENCES file_object ON DELETE SET NULL (receipt_file_id),
  CHECK ((payer_kind = 'member') = (payer_member_id IS NOT NULL)),
  CHECK (split_kind = 'equal' OR participants_mode = 'manual'),
  CHECK (end_date >= start_date),
  CHECK (num_nulls(source_kind, source_route_id, source_stop_id) IN (0, 3)),
  CHECK (source_from_stop_id IS NULL OR source_kind IS NOT NULL),
  CHECK (num_nulls(rate_table_version, rate_from, rate_to, rate_num, rate_den) IN (0, 5)),
  CHECK (rate_from = cost_currency)
);
CREATE INDEX ON booking_item (trip_id, source_key); -- no es único: el legacy trae claves repetidas
CREATE INDEX ON booking_item (trip_id, payer_member_id);
CREATE UNIQUE INDEX booking_item_receipt_file_key
  ON booking_item (trip_id, receipt_file_id) WHERE receipt_file_id IS NOT NULL;

CREATE TABLE booking_item_participant (
  trip_id           uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  item_id           uuid NOT NULL,
  member_id         uuid NOT NULL,
  position          integer NOT NULL CHECK (position >= 0), -- decide quién recibe el céntimo sobrante
  share_hundredths  integer CHECK (share_hundredths BETWEEN 1 AND 100000),
  exact_minor       amount_minor CHECK (exact_minor > 0),
  PRIMARY KEY (trip_id, item_id, member_id),
  UNIQUE (trip_id, item_id, position) DEFERRABLE,
  FOREIGN KEY (trip_id, item_id) REFERENCES booking_item ON DELETE CASCADE,
  FOREIGN KEY (trip_id, member_id) REFERENCES trip_member,
  CHECK (share_hundredths IS NULL OR exact_minor IS NULL)
);
CREATE INDEX ON booking_item_participant (trip_id, member_id);
