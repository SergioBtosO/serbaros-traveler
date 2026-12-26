DO $$
BEGIN
  IF current_setting('statement_timeout') <> '0' OR current_setting('lock_timeout') <> '0' THEN
    RAISE EXCEPTION 'La migración ha heredado los límites de la API';
  END IF;
END $$;
