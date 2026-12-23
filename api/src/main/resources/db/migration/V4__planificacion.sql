-- Módulo planning.

CREATE TABLE trip_plan (
  trip_id           uuid PRIMARY KEY REFERENCES trip ON DELETE CASCADE,
  version           integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  agenda_route_id   uuid NOT NULL,
  budget_tier       text NOT NULL CHECK (budget_tier IN ('budget', 'mid', 'comfort')),
  display_currency  currency_code NOT NULL,
  route_style       jsonb NOT NULL CHECK (jsonb_typeof(route_style) = 'object'),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  created_by        uuid REFERENCES user_account ON DELETE SET NULL,
  updated_by        uuid REFERENCES user_account ON DELETE SET NULL
);

-- El CHECK y el UNIQUE juntos impiden una cuarta ruta, también con dos altas a la vez (RN-22).
CREATE TABLE route (
  trip_id     uuid NOT NULL REFERENCES trip_plan ON DELETE CASCADE,
  id          uuid NOT NULL,
  position    smallint NOT NULL CHECK (position BETWEEN 0 AND 2),
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trip_id, id),
  UNIQUE (trip_id, position) DEFERRABLE
);

-- El plan y su primera ruta se apuntan mutuamente: se comprueba al confirmar la transacción.
ALTER TABLE trip_plan ADD CONSTRAINT trip_plan_agenda_route_fkey
  FOREIGN KEY (trip_id, agenda_route_id) REFERENCES route (trip_id, id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE route_stop (
  trip_id              uuid NOT NULL,
  id                   uuid NOT NULL, -- única en todo el plan (C7)
  route_id             uuid NOT NULL,
  position             integer NOT NULL CHECK (position >= 0),
  place_name           text NOT NULL CHECK (place_name ~ '\S' AND char_length(place_name) <= 200),
  country_key          text CHECK (char_length(country_key) BETWEEN 1 AND 200),
  country_name_es      text NOT NULL DEFAULT '' CHECK (char_length(country_name_es) <= 200),
  country_name_en      text NOT NULL DEFAULT '' CHECK (char_length(country_name_en) <= 200),
  lat                  double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon                  double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  nights               integer NOT NULL CHECK (nights BETWEEN 0 AND 3650),
  transport_from_prev  transport_mode NOT NULL,
  connected_from_prev  boolean NOT NULL,
  -- NULL = usar la estimación; 0 = gratis. No es lo mismo.
  lodging_minor        amount_minor CHECK (lodging_minor >= 0),
  lodging_currency     currency_code,
  food_minor           amount_minor CHECK (food_minor >= 0),
  food_currency        currency_code,
  leg_minor            amount_minor CHECK (leg_minor >= 0),
  leg_currency         currency_code,
  paint_color          hex_color NOT NULL,
  paint_category       text NOT NULL
                       CHECK (paint_category IN ('visited', 'wishlist', 'favorite', 'lived', 'custom')),
  PRIMARY KEY (trip_id, id),
  UNIQUE (trip_id, route_id, position) DEFERRABLE,
  FOREIGN KEY (trip_id, route_id) REFERENCES route ON DELETE CASCADE,
  CHECK ((lodging_minor IS NULL) = (lodging_currency IS NULL)),
  CHECK ((food_minor IS NULL) = (food_currency IS NULL)),
  CHECK ((leg_minor IS NULL) = (leg_currency IS NULL))
);

CREATE TABLE painted_country (
  trip_id      uuid NOT NULL REFERENCES trip_plan ON DELETE CASCADE,
  country_key  text NOT NULL CHECK (char_length(country_key) BETWEEN 1 AND 200),
  color        hex_color NOT NULL,
  category     text NOT NULL CHECK (category IN ('visited', 'wishlist', 'favorite', 'lived', 'custom')),
  name_es      text NOT NULL DEFAULT '' CHECK (char_length(name_es) <= 200),
  name_en      text NOT NULL DEFAULT '' CHECK (char_length(name_en) <= 200),
  PRIMARY KEY (trip_id, country_key)
);

-- La ruta en edición es de cada persona. Sin fila se usa la de agenda (D-103).
CREATE TABLE trip_user_state (
  trip_id           uuid NOT NULL REFERENCES trip ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES user_account ON DELETE CASCADE,
  editing_route_id  uuid NOT NULL,
  PRIMARY KEY (trip_id, user_id),
  FOREIGN KEY (trip_id, editing_route_id) REFERENCES route ON DELETE CASCADE
);
CREATE INDEX ON trip_user_state (user_id);
