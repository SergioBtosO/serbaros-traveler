# Runbook: incidentes

> Alcance: servidor de la V1 `1.0.0` (`TV2-018`). Qué hacer cuando llega un aviso, se filtra un secreto o alguien ve datos que no debía.
> **Sin probar en el VPS.** El SQL está ensayado en local con `postgres:18`. Corrige aquí lo que no coincida la primera vez.

**El repositorio es público.** Los detalles de un incidente, las capturas y los registros no van nunca en un issue ni en un PR.

## Los avisos

Llegan por correo desde [Healthchecks.io](https://healthchecks.io/). Cada comprobación avisa si algo falla o si deja de tener noticias. Cómo crearlas: [server-backup.md](server-backup.md#2-avisos).

| Comprobación | Avisa cuando                                                                                             | Dónde mirar el motivo                                   |
| ------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Servicio     | La web, la API o PostgreSQL no responden tres minutos seguidos                                           | Registros de `backup`, línea `ALERTA`                   |
| Servidor     | Memoria por encima del 85 % o disco por encima del 80 %, tres minutos seguidos                           | Registros de `backup`, línea `ALERTA`                   |
| API          | En 5 minutos, 10 respuestas `5xx`, o 50 respuestas `403` o `404` a la misma cuenta. O la API está parada | Registros de `api`, línea `ALERTA`                      |
| Copia        | No hay copia buena en 26 horas, o ha fallado la purga de datos caducados                                 | [Tabla de mensajes](server-backup.md#si-llega-un-aviso) |
| Borrados     | La lista de borrados no sale del VPS                                                                     | [Tabla de mensajes](server-backup.md#si-llega-un-aviso) |
| Escaneo      | Una imagen publicada tiene una vulnerabilidad crítica con arreglo, o el escaneo no se ha hecho           | GitHub, **Actions → Escaneo semanal de las imágenes**   |

**Si llegan varios a la vez**, lo normal es que se haya caído el VPS o su red: empieza por ahí.

### La web, la API o PostgreSQL no responden

1. Entra en Coolify. Si no abre, mira el estado del VPS en el panel del proveedor.
2. Mira qué recurso está parado o reiniciándose, y sus registros.
3. Si empezó con un despliegue, [vuelve a la versión anterior](deploy-api.md#volver-a-la-versión-anterior).
4. Si los datos no están o no cuadran, no toques nada y ve a [Pérdida de datos](#pérdida-de-datos).

Mientras tanto, la app sigue mostrando la copia sin conexión de los viajes.

Si todo responde desde fuera y aun así avisa, puede que el VPS no llegue a su propio dominio. Compruébalo en la terminal de `backup`: `rclone copyurl --stdout https://<dominio>/healthz`.

### Memoria o disco

```bash
free -m; docker stats --no-stream; df -h; docker system df
```

- **Memoria:** apaga primero el backend de `development` y después el de `staging` ([06, §3](../architecture/backend/06-despliegue-backup-y-auditoria.md#contingencia)). Si se repite, toca ampliar el VPS.
- **Disco:** `docker image prune -a` borra las imágenes que no usa ningún contenedor. **Nunca** `docker volume prune` ni `docker system prune --volumes`: puede borrar datos.

### Muchos errores `5xx`

Busca en los registros de `api` las líneas con `error.type`. Todas las de una petición comparten `correlationId`. Los `503` suelen ser PostgreSQL o Garage.

### Muchos `403` o `404` a una cuenta

Puede ser alguien que prueba ids de viajes ajenos, o un fallo de la app. La línea `ALERTA` lleva su `userId`, igual que cada `403` y `404`.

1. Mira qué rutas pide. Si son siempre las mismas y con pausas regulares, parece un fallo de la app.
2. Mira qué ha hecho la cuenta:

   ```sql
   SELECT at, action, outcome, trip_id, target_id FROM security_audit_event
   WHERE actor_user_id = '<cuenta>' ORDER BY at DESC LIMIT 100;
   ```

3. Si parece un ataque, [cierra sus sesiones](#cerrar-sesiones) y suspéndela en Logto. Un `404` significa que no ha visto nada. Si algún dato ha llegado a salir, es una [brecha](#datos-personales-expuestos).

### Vulnerabilidad en una imagen

El resumen del workflow dice cuál. Si es `traveler-…`, sube la versión de la biblioteca o de la imagen base en un PR y despliega la nueva. En `production` se despliega un SHA, que puede ser anterior a la etiqueta `production` que mira el escaneo: comprueba que está al día.

Las de PostgreSQL, Garage y `curl` solo se informan, porque las arregla quien las publica. Cuando salga una versión nueva, cambia su huella en `api/docker-compose.yml`, `api/src/test/resources/postgres-image.txt`, `api/backup/` y `deploy/coolify/`.

El escaneo no mira Coolify, su proxy ni el sistema del VPS: actualízalos aparte.

## Un secreto filtrado

1. Cámbialo ya, sin esperar a saber cómo se filtró: [Cambiar los secretos](deploy-api.md#cambiar-los-secretos).
2. Si está en Git, borrarlo del historial no basta: cuenta como público.
3. Mira si alguien lo ha usado: la auditoría, los registros y la actividad de la cuenta de Google o de Logto.

| Secreto                        | Además                                                                                                                                                                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contraseña de PostgreSQL       | La base de datos no se publica: quien la usara ya estaba dentro del VPS. Trátalo como una brecha                                                                                                      |
| Clave de cifrado de las copias | Quien tenga también acceso a la cuenta de Google puede leerlo todo. Pon una nueva **y otra carpeta** en `TRAVELER_BACKUP_FOLDER`. Guarda la antigua hasta que caduquen sus copias y bórralas entonces |
| Permiso de Google              | Retíralo en la cuenta de Google y [crea otro](server-backup.md#1-google-drive)                                                                                                                        |
| Dirección de Healthchecks.io   | Quien la tenga puede callar la alarma. Crea otra comprobación                                                                                                                                         |

## Cerrar sesiones

En la terminal de PostgreSQL, con `psql -U postgres -d traveler`. Para una sola cuenta, añade `AND user_id = '<cuenta>'` a la primera, o `WHERE user_id = '<cuenta>'` a la segunda.

**Si alguien ha entrado en una cuenta ajena o ha robado un dispositivo:** cierra y, cuando cada dispositivo vuelva a conectarse, borra la copia sin conexión que guarda.

```sql
UPDATE auth_session SET revoked_at = now() WHERE revoked_at IS NULL;
```

**Por precaución**, como tras cambiar un secreto: solo obliga a entrar otra vez. La copia sin conexión queda bloqueada hasta entonces.

```sql
DELETE FROM auth_session;
```

Las dos se notan en la siguiente petición. Ninguna borra viajes de la cuenta. Un dispositivo que no se conecta conserva su copia.

## Pérdida de datos

1. **Para la API** desde Coolify: así nadie escribe encima.
2. **No borres ni recrees** PostgreSQL ni Garage, aunque parezcan vacíos.
3. En la terminal de `backup`, `bash /backup/run.sh list` enumera las copias. Las antiguas se retiran cuando termina una copia nueva: si dudas de los datos actuales, para también `backup`.
4. [Restaura](server-backup.md#restaurar) en recursos nuevos. Se pierde lo escrito desde la última copia, 24 horas como mucho.

Si solo falta un viaje, restaura igualmente en recursos aparte y decide después cómo devolverlo. No hay forma automática de recuperar uno solo.

## Datos personales expuestos

Una brecha es también una pérdida o un cambio de datos, no solo que alguien los vea.

1. **Anota la hora** en que lo has sabido. Desde ahí cuentan **72 horas** para notificarlo a la autoridad, que en España es la AEPD.
2. **Córtalo:** para la API, [cierra las sesiones](#cerrar-sesiones) y [cambia los secretos](deploy-api.md#cambiar-los-secretos) afectados.
3. **Guarda las pruebas fuera del VPS**, cifradas. Los registros se borran a los 14 días.

   ```bash
   umask 077; journalctl CONTAINER_NAME=<contenedor> --since "3 days ago" -o cat > incidente.log
   ```

4. **Averigua el alcance.** Quién ha tocado un viaje y a qué cuentas afecta:

   ```sql
   SELECT at, actor_user_id, action, outcome, target_id FROM security_audit_event
   WHERE trip_id = '<viaje>' ORDER BY at;

   SELECT a.id, a.email, m.role FROM trip_membership m JOIN user_account a ON a.id = m.user_id
   WHERE m.trip_id = '<viaje>';
   ```

   Un viaje tiene también datos de integrantes sin cuenta: documento, fecha de nacimiento, teléfono y correo.

5. **Notifica a la AEPD** desde su [sede electrónica](https://sedeaepd.gob.es/sede-electronica-web/vistas/infoSede/nbs/guiadoBrechasInicio.jsf), salvo que sea improbable que haya riesgo para las personas. Si aún no lo sabes todo, notifica y complétalo después. Pasadas las 72 horas, explica el retraso.
6. **Avisa a las personas afectadas** sin demora si el riesgo para ellas es alto.
7. **Déjalo por escrito siempre**, aunque no haya que notificarlo: qué pasó, sus efectos y qué se hizo.

Las normas son los artículos 33 y 34 del [RGPD](https://eur-lex.europa.eu/eli/reg/2016/679/oj/spa); la [AEPD](https://www.aepd.es/derechos-y-deberes/cumple-tus-deberes/medidas-de-cumplimiento/brechas-de-datos-personales-notificacion) explica cómo valorarlo. Esto es una guía de actuación, no asesoramiento legal: consulta a quien te asesore antes de decidir que no hace falta notificar.

## Al terminar

En un documento privado: cuándo empezó, cuándo se supo, a quién afectó, qué se hizo y qué se cambia para que no se repita. Lo que se cambie sí va al repositorio, sin los detalles.
