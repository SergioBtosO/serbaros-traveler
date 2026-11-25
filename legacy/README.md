# legacy/ — fuente funcional inmutable

| Archivo | Qué es |
|---|---|
| `index.html` | **Fuente funcional legacy.** Captura de producción de https://traveler.serbaros.com del 25-nov-2026 (v33 TailAdmin + parches). |
| `PROVENANCE-headers.txt` | Cabeceras HTTP de la captura (fecha y ETag de Netlify). |
| `reference/index-diseno.html` | Solo referencia de diseño: `serbaros-traveling-diseno/index.html` (v33 TailAdmin sin los parches de producción). |
| `SHA256SUMS` | Hashes esperados. |

- SHA-256 de `index.html`: `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001` (1.175.237 bytes).
- ETag de producción en la captura: `"861caa296d422db38d78d847db326815-ssl"`. Se verificó otra vez el 25-nov-2026 a las 00:27 UTC y no había cambiado.
- La fuente **no se edita**. Es un HTML monolítico con Custom Elements nativos (`registerTravelerTailAdminV33Components`): no es Angular ni Zard UI.
- La línea `-text` de `.gitattributes` mantiene los bytes exactos al clonar.
- El script de Netlify (`/.netlify/scripts/hud`) que aparece al final lo inyecta el hosting y no forma parte de la fuente funcional.
- Los comportamientos de producción contrarios a ADR-005 (borrado de portadas sin aviso, importación que reemplaza o sobrescribe sin backup) están en la guía consolidada, discrepancia D1c. No se replican.

Verificación:

```sh
cd legacy && sha256sum -c SHA256SUMS
```

```powershell
(Get-FileHash .\legacy\index.html -Algorithm SHA256).Hash
```
