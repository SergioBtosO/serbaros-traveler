-- El volcado, el recuento y la lista de archivos ven exactamente lo mismo: comparten la instantánea.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS snapshot, now()::text AS started \gset
\setenv SNAPSHOT :snapshot
\pset fieldsep '\t'
\o manifest.tsv
SELECT 'started_at', :'started';
SELECT 'rows', table_name,
       (xpath('/row/c/text()',
              query_to_xml(format('SELECT count(*) AS c FROM public.%I', table_name), false, true, '')))[1]
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
\o objects.txt
SELECT substr(object_key, length('files/') + 1) FROM file_object WHERE status = 'ready';
\o
\! pg_dump --format=custom --snapshot="$SNAPSHOT" --file=traveler.dump && touch complete
COMMIT;
