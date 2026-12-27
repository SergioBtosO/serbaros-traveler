-- Archivos (TV2-016).

-- Si lo cita una entidad. Uno «pending» y enlazado es de una subida única: tiene 7 días para llegar, y no
-- 24 horas (04, §4). Uno «ready» sin enlazar se borra. Lo escribe «files», que no lee las demás tablas.
ALTER TABLE file_object ADD COLUMN linked boolean NOT NULL DEFAULT false;

-- Aún no hay ningún archivo: la API no los admitía. Cubre los que se hubieran creado a mano.
UPDATE file_object f SET linked = true
WHERE EXISTS (SELECT 1 FROM trip t WHERE t.id = f.trip_id AND t.cover_file_id = f.id)
   OR EXISTS (SELECT 1 FROM booking_item b WHERE b.trip_id = f.trip_id AND b.receipt_file_id = f.id)
   OR EXISTS (SELECT 1 FROM payment p WHERE p.trip_id = f.trip_id AND p.receipt_file_id = f.id)
   OR EXISTS (SELECT 1 FROM experience e WHERE e.trip_id = f.trip_id AND e.photo_file_id = f.id);

-- «object_key» es la clave temporal, la única que se firma para escribir, hasta que el archivo se verifica.
-- Entonces pasa a ser la de la copia verificada, que nunca se ha expuesto (05, §3).
ALTER TABLE file_object ADD CONSTRAINT file_object_verified_check CHECK (status <> 'ready' OR sha256 IS NOT NULL);

-- Lo que revisa la limpieza.
CREATE INDEX file_object_cleanup ON file_object (created_at) WHERE status = 'pending' OR NOT linked;

-- Un viaje subido o duplicado se guarda con su portada, y el archivo cita al viaje: se comprueba al terminar.
ALTER TABLE trip ALTER CONSTRAINT trip_cover_file_fkey DEFERRABLE INITIALLY DEFERRED;

-- Si faltan adjuntos por llegar lo dicen los propios archivos: guardarlo aparte podía contradecirlos.
ALTER TABLE trip_import DROP COLUMN status;
