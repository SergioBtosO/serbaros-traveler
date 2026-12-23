-- La tasa aplicada es la de la moneda del importe hacia EUR, como en la app (D-48). booking_item ya lo exige.
ALTER TABLE payment
  ADD CONSTRAINT payment_rate_from_check CHECK (rate_from = amount_currency);

ALTER TABLE fund_contribution
  ADD CONSTRAINT fund_contribution_rate_check CHECK (rate_from = amount_currency AND rate_to = 'EUR');
