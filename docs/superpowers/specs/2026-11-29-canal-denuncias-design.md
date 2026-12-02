# Canal de denuncias — sistema interno de información (#34)

Ley 2/2023 (BOE-A-2023-4513). HR-Core da la herramienta; designar a la persona responsable del sistema, comunicarlo a
la Autoridad Independiente de Protección del Informante y aprobar la política interna corresponde a la empresa.

## Requisitos que cubre
- Comunicación por escrito, **anónima** o con identificación (art. 7.3).
- **Código de seguimiento** para la persona informante: consultar el estado, leer las respuestas y aportar más información
  sin identificarse (art. 9.2 c, d).
- **Acuse de recibo en 7 días naturales** y **respuesta en 3 meses** desde la recepción, ampliable otros 3 en casos de
  especial complejidad con motivo (art. 9.2 c, d).
- Gestión solo por las personas **responsables del canal** que designe administración (art. 8). Administración, por
  serlo, **no** ve las comunicaciones.
- **Libro-registro** de las comunicaciones y de lo hecho con ellas, sin el contenido (art. 26).
- **Separado** del resto de datos: tablas propias, contenido cifrado (AES-256-GCM, clave derivada con HKDF, info
  `whistleblowing`), avisos y correos sin contenido, sin IP ni navegador guardados, sin sesión en el formulario público.
- **Conservación** (art. 32): si a los 3 meses de la recepción no se han iniciado actuaciones (nunca pasó a «en
  investigación» o se cerró como inadmitida), se suprimen el contenido y la identidad y queda solo la entrada anónima del
  libro-registro. Nada se conserva más de 10 años: a los 10 años del cierre se suprime todo.
- **Información de canales externos** (art. 25): texto en la página pública con la Autoridad Independiente de Protección
  del Informante y las autoridades autonómicas; la empresa puede añadir el suyo.

## Diseño
- `memberships.whistleblowing_manager` (responsable del canal). Ajuste de empresa `whistleblowingEnabled` (solo con al
  menos una persona responsable) y `whistleblowingInfo` (texto propio opcional).
- Tablas `whistleblowing_reports` (hash SHA-256 del código, categoría, contenido cifrado, estado, plazos, resultado),
  `whistleblowing_messages` (cifrados, autor INFORMANT/MANAGER) y `whistleblowing_events` (libro-registro).
- Estados: `RECEIVED` → `ACKNOWLEDGED` → `IN_PROGRESS` → `CLOSED` (resultado: `FOUNDED`, `UNFOUNDED`, `DISMISSED`,
  `FORWARDED`). Acusar recibo es explícito (con mensaje automático a la persona informante).
- Código: 20 caracteres base32 en grupos (100 bits), se muestra una sola vez. La consulta va por POST (el código nunca va
  en la URL) y con límite de peticiones.
- Avisos a responsables: comunicación nueva, mensaje nuevo, acuse por vencer (2 días) y respuesta por vencer (14 días).
- Web: página pública `/canal/:empresa` (enviar o consultar) enlazada desde el menú para toda la plantilla; página de
  gestión `/whistleblowing` solo para responsables; activación y responsables en Empresa.
- Demo: canal activo con una comunicación de ejemplo; en la demo no se aceptan comunicaciones nuevas (el texto sería
  visible para cualquiera).
