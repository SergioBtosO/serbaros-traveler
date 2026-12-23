-- Módulo finance. No hay tabla de gastos (son booking_item) ni de liquidaciones (se calculan).

CREATE TABLE payment (
  trip_id             uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id                  uuid NOT NULL,
  version             integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  from_member_id      uuid NOT NULL,
  to_member_id        uuid NOT NULL,
  amount_minor        amount_minor NOT NULL CHECK (amount_minor > 0),
  amount_currency     currency_code NOT NULL,
  rate_table_version  text NOT NULL CHECK (char_length(rate_table_version) BETWEEN 1 AND 60),
  rate_from           currency_code NOT NULL,
  rate_to             currency_code NOT NULL CHECK (rate_to = 'EUR'),
  rate_num            rate_part NOT NULL,
  rate_den            rate_part NOT NULL,
  type                text NOT NULL CHECK (type IN ('full', 'partial')),
  date                date NOT NULL,
  method              text NOT NULL
                      CHECK (method IN ('Transferencia', 'Bizum / Nequi', 'Efectivo', 'Tarjeta', 'Otro')),
  notes               text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  receipt_file_id     uuid,
  receipt_name        text NOT NULL DEFAULT '' CHECK (char_length(receipt_name) <= 200),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  created_by          uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by          uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, id),
  FOREIGN KEY (trip_id, from_member_id) REFERENCES trip_member,
  FOREIGN KEY (trip_id, to_member_id) REFERENCES trip_member,
  FOREIGN KEY (trip_id, receipt_file_id) REFERENCES file_object ON DELETE SET NULL (receipt_file_id),
  CHECK (from_member_id <> to_member_id)
);
CREATE INDEX ON payment (trip_id, from_member_id);
CREATE INDEX ON payment (trip_id, to_member_id);
CREATE UNIQUE INDEX payment_receipt_file_key
  ON payment (trip_id, receipt_file_id) WHERE receipt_file_id IS NOT NULL;

CREATE TABLE common_fund (
  trip_id     uuid PRIMARY KEY REFERENCES trip ON DELETE CASCADE,
  version     integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  closed      boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by  uuid REFERENCES user_account ON DELETE SET NULL
);

CREATE TABLE fund_contribution (
  trip_id             uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  id                  uuid NOT NULL,
  position            integer NOT NULL CHECK (position >= 0),
  member_id           uuid NOT NULL,
  amount_minor        amount_minor NOT NULL CHECK (amount_minor > 0),
  amount_currency     currency_code NOT NULL,
  -- Se convierte una sola vez, al registrar el aporte (D-13). Puede ser 0 si es muy pequeño.
  amount_eur_minor    amount_minor NOT NULL CHECK (amount_eur_minor >= 0),
  rate_table_version  text NOT NULL CHECK (char_length(rate_table_version) BETWEEN 1 AND 60),
  rate_from           currency_code NOT NULL,
  rate_to             currency_code NOT NULL,
  rate_num            rate_part NOT NULL,
  rate_den            rate_part NOT NULL,
  date                date NOT NULL,
  method              text NOT NULL CHECK (method ~ '\S' AND char_length(method) <= 40),
  notes               text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 200),
  status              text NOT NULL CHECK (status IN ('paid', 'pending')),
  origin              text NOT NULL CHECK (origin IN ('manual', 'deficit-share', 'deficit-advance')),
  created_by          uuid REFERENCES user_account ON DELETE SET NULL,
  PRIMARY KEY (trip_id, id),
  UNIQUE (trip_id, position) DEFERRABLE,
  FOREIGN KEY (trip_id) REFERENCES common_fund ON DELETE CASCADE,
  FOREIGN KEY (trip_id, member_id) REFERENCES trip_member
);
CREATE INDEX ON fund_contribution (trip_id, member_id);

-- Restablecer borra las tasas, no la fila: la versión nombra la tabla y nunca retrocede.
CREATE TABLE trip_exchange_rates (
  trip_id     uuid PRIMARY KEY REFERENCES trip ON DELETE CASCADE,
  version     integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by  uuid REFERENCES user_account ON DELETE SET NULL
);

-- Unidades por 1 EUR. Parcial: las monedas que faltan heredan «legacy-2026-11».
CREATE TABLE trip_exchange_rate (
  trip_id   uuid NOT NULL REFERENCES trip_exchange_rates ON DELETE CASCADE,
  currency  currency_code NOT NULL CHECK (currency <> 'EUR'),
  rate_num  rate_part NOT NULL,
  rate_den  rate_part NOT NULL,
  PRIMARY KEY (trip_id, currency)
);
