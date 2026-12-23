-- Tipos comunes y módulo identity. Diseño: docs/architecture/backend/02-modelo-relacional.md.

-- Un dominio es un tipo con su CHECK: la lista de monedas o el límite de un importe se cambian una vez.
CREATE DOMAIN currency_code AS char(3)
  CHECK (VALUE IN ('EUR', 'USD', 'COP', 'GBP', 'MXN', 'JPY', 'CHF', 'CAD', 'BRL', 'ARS', 'CLP', 'PEN'));
-- Mayor entero que JavaScript representa sin perder precisión.
CREATE DOMAIN amount_minor AS bigint CHECK (VALUE BETWEEN -9007199254740991 AND 9007199254740991);
-- Numerador o denominador de una tasa: hasta 18 cifras.
CREATE DOMAIN rate_part AS bigint CHECK (VALUE BETWEEN 1 AND 999999999999999999);
CREATE DOMAIN hex_color AS text CHECK (VALUE ~ '^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$');
CREATE DOMAIN transport_mode AS text
  CHECK (VALUE IN ('plane', 'train', 'bus', 'car', 'moto', 'walk', 'ship'));
CREATE DOMAIN sha256_hash AS bytea CHECK (octet_length(VALUE) = 32);

-- Sin created_by ni updated_by: a una cuenta solo la cambia su titular.
CREATE TABLE user_account (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(), -- v4: un v7 diría cuándo se creó la cuenta
  version       integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  issuer        text NOT NULL,
  subject       text NOT NULL,
  display_name  text CHECK (char_length(display_name) BETWEEN 1 AND 60),
  email         text CHECK (char_length(email) <= 254), -- solo si está verificado; no identifica
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleting')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer, subject)
);

CREATE TABLE user_seen_notification (
  user_id           uuid NOT NULL REFERENCES user_account ON DELETE CASCADE,
  notification_key  text NOT NULL CHECK (char_length(notification_key) BETWEEN 1 AND 200),
  seen_at           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, notification_key)
);

CREATE TABLE auth_session (
  id                   uuid PRIMARY KEY DEFAULT uuidv7(),
  token_hash           sha256_hash NOT NULL UNIQUE,
  user_id              uuid NOT NULL REFERENCES user_account ON DELETE CASCADE,
  provider_session_id  text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  last_seen_at         timestamptz NOT NULL DEFAULT now(),
  idle_expires_at      timestamptz NOT NULL,
  expires_at           timestamptz NOT NULL,
  revoked_at           timestamptz,
  reauthenticated_at   timestamptz
);
CREATE INDEX ON auth_session (user_id);
CREATE INDEX ON auth_session (provider_session_id);

-- Marca de una sesión cuya cuenta se borró. Sin FK ni datos de la persona.
CREATE TABLE revoked_session (
  token_hash  sha256_hash PRIMARY KEY,
  expires_at  timestamptz NOT NULL
);
CREATE INDEX ON revoked_session (expires_at);

CREATE TABLE login_attempt (
  state_hash         sha256_hash PRIMARY KEY,
  purpose            text NOT NULL CHECK (purpose IN ('login', 'reauth')),
  reauth_session_id  uuid REFERENCES auth_session ON DELETE CASCADE,
  created_at         timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  nonce              text NOT NULL,
  code_verifier      text NOT NULL,
  return_to          text NOT NULL,
  browser_hash       sha256_hash NOT NULL,
  CHECK ((purpose = 'reauth') = (reauth_session_id IS NOT NULL))
);
CREATE INDEX ON login_attempt (reauth_session_id);

-- Sin FK: sobrevive a la cuenta hasta borrar la identidad en el proveedor.
CREATE TABLE identity_deletion (
  issuer        text NOT NULL,
  subject       text NOT NULL,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  attempts      integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  PRIMARY KEY (issuer, subject)
);
