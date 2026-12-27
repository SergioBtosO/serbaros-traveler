-- Un viaje con algo en cada tabla. Datos ficticios. Los ids siguen un patrón: el primer bloque dice qué son.
INSERT INTO user_account (id, issuer, subject, display_name) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'https://idp.test', 'ana', 'Ana'),
  ('a0000000-0000-4000-8000-000000000002', 'https://idp.test', 'bruno', 'Bruno');
INSERT INTO trip (id, title, members_min, members_max, base_currency, goal_scope, goal_minor, goal_currency,
                  fields_config, created_by, updated_by) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Viaje ficticio', 1, 4, 'EUR', 'group', 100000, 'EUR',
   '{"birthDate":"optional","document":"optional","city":"optional","country":"optional","phone":"optional","email":"optional"}',
   'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001');
INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key, status, uploaded_by, verified_at, sha256, linked) VALUES
  ('10000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'cover', 'image/jpeg', 10, 'k1', 'ready', 'a0000000-0000-4000-8000-000000000001', now(), sha256('1'), true),
  ('10000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'booking-receipt', 'application/pdf', 10, 'k2', 'pending', 'a0000000-0000-4000-8000-000000000001', NULL, NULL, true),
  ('10000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000003', 'payment-receipt', 'application/pdf', 10, 'k3', 'ready', 'a0000000-0000-4000-8000-000000000002', now(), sha256('3'), true),
  ('10000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000004', 'experience-photo', 'image/png', 10, 'k4', 'ready', 'a0000000-0000-4000-8000-000000000002', now(), sha256('4'), true);
UPDATE trip SET cover_file_id = 'f0000000-0000-4000-8000-000000000001';
INSERT INTO trip_origin (trip_id, id, position, name, name_key) VALUES
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 0, 'Bogotá', 'bogota');
-- 1: Ana, con cuenta. 2: Bruno, propuesto. 3: Carla, sin historial y con una invitación.
INSERT INTO trip_member (trip_id, id, position, name, role, status, color, lives_in, origin_id) VALUES
  ('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 0, 'Ana', 'organizer', 'confirmed', '#123456', 'origin', '20000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 1, 'Bruno', 'traveler', 'confirmed', '#abc', 'none', NULL),
  ('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 2, 'Carla', 'guest', 'pending', '#def', 'none', NULL);
INSERT INTO member_personal_data (trip_id, member_id, document) VALUES
  ('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'FICTICIO-1');
INSERT INTO trip_group (trip_id, id, position, name, types) VALUES
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 0, 'Pareja', '{couple,room}');
INSERT INTO trip_group_member (trip_id, group_id, member_id, position) VALUES
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 0),
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 1);
INSERT INTO trip_membership (trip_id, user_id, role, member_id, proposed_member_id) VALUES
  ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'owner', '30000000-0000-4000-8000-000000000001', NULL),
  ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'editor', NULL, '30000000-0000-4000-8000-000000000003');
INSERT INTO trip_invitation (trip_id, id, token_hash, role, member_id, expires_at, created_by) VALUES
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', sha256('t'), 'viewer', '30000000-0000-4000-8000-000000000003', now() + interval '7 days', 'a0000000-0000-4000-8000-000000000001');
INSERT INTO trip_plan (trip_id, agenda_route_id, budget_tier, display_currency, route_style) VALUES
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'mid', 'EUR', '{}');
INSERT INTO route (trip_id, id, position, name) VALUES
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 0, 'Principal'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 1, 'Alternativa');
INSERT INTO route_stop (trip_id, id, route_id, position, place_name, lat, lon, nights, transport_from_prev, connected_from_prev, lodging_minor, lodging_currency, paint_color, paint_category) VALUES
  ('10000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 0, 'Madrid', 40.4, -3.7, 2, 'plane', true, 0, 'EUR', '#fff', 'wishlist');
INSERT INTO painted_country (trip_id, country_key, color, category) VALUES
  ('10000000-0000-4000-8000-000000000001', 'ESP', '#fff', 'visited');
INSERT INTO trip_user_state (trip_id, user_id, editing_route_id) VALUES
  ('10000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002');
INSERT INTO booking_gate (trip_id) VALUES ('10000000-0000-4000-8000-000000000001');
INSERT INTO booking_checklist_task (trip_id, id, position, text) VALUES
  ('10000000-0000-4000-8000-000000000001', 'chk_1', 0, 'Pasaportes');
INSERT INTO booking_item (trip_id, id, category, title, status, cost_minor, cost_currency, payer_kind, payer_member_id, participants_mode, split_kind, receipt_file_id, receipt_name) VALUES
  ('10000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'lodging', 'Hotel', 'paid', 13000, 'EUR', 'member', '30000000-0000-4000-8000-000000000001', 'manual', 'shares', 'f0000000-0000-4000-8000-000000000002', 'recibo.pdf');
INSERT INTO booking_item_participant (trip_id, item_id, member_id, position, share_hundredths) VALUES
  ('10000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 0, 150),
  ('10000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 1, 100);
INSERT INTO payment (trip_id, id, from_member_id, to_member_id, amount_minor, amount_currency, rate_table_version, rate_from, rate_to, rate_num, rate_den, type, date, method, receipt_file_id, receipt_name) VALUES
  ('10000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 5200, 'EUR', 'legacy-2026-11', 'EUR', 'EUR', 1, 1, 'full', '2027-04-10', 'Efectivo', 'f0000000-0000-4000-8000-000000000003', 'pago.pdf');
INSERT INTO common_fund (trip_id) VALUES ('10000000-0000-4000-8000-000000000001');
INSERT INTO fund_contribution (trip_id, id, position, member_id, amount_minor, amount_currency, amount_eur_minor, rate_table_version, rate_from, rate_to, rate_num, rate_den, date, method, status, origin, created_by) VALUES
  ('10000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 0, '30000000-0000-4000-8000-000000000002', 1000, 'EUR', 1000, 'legacy-2026-11', 'EUR', 'EUR', 1, 1, '2027-04-10', 'Efectivo', 'paid', 'manual', 'a0000000-0000-4000-8000-000000000002');
INSERT INTO trip_exchange_rates (trip_id) VALUES ('10000000-0000-4000-8000-000000000001');
INSERT INTO trip_exchange_rate (trip_id, currency, rate_num, rate_den) VALUES
  ('10000000-0000-4000-8000-000000000001', 'COP', 999999999999999999, 999999999999999998);
INSERT INTO agenda_entry (trip_id, id, date, time, type, title) VALUES
  ('10000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', '2027-04-10', '10:00', 'activity', 'Museo');
INSERT INTO experience (trip_id, item_key, done, rating, photo_file_id) VALUES
  ('10000000-0000-4000-8000-000000000001', 'entry:c0000000-0000-4000-8000-000000000001', true, 5, 'f0000000-0000-4000-8000-000000000004');
INSERT INTO activity_log (trip_id, id, category, text, actor_user_id) VALUES
  ('10000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'trip', 'Viaje creado', 'a0000000-0000-4000-8000-000000000001');
INSERT INTO trip_import (user_id, trip_id, idempotency_key, payload_sha256, bundle_version, counts, notices) VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', sha256('b'), 1, '{}', '[]');
