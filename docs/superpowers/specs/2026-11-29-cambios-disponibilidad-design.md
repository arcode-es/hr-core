# Cambio de turnos y disponibilidad (#36)

## Cambio de turnos
- Una persona propone, para un turno suyo **publicado y futuro**, a un compañero de la empresa:
  - **cederlo** (el compañero se queda el turno), o
  - **intercambiarlo** por un turno publicado y futuro del compañero.
- Flujo: `PENDING_PEER` → el compañero acepta → `PENDING_APPROVAL` → quien supervisa aprueba → `APPROVED` y el cuadrante
  se actualiza solo (los turnos cambian de persona). Otros finales: `DECLINED` (el compañero no acepta), `REJECTED` (no
  se aprueba), `CANCELLED` (quien lo propuso lo retira), `VOIDED` (ya no es posible: un turno cambió, se borró o empezó,
  o lo resolvió otro cambio).
- Al aprobar se vuelve a comprobar todo dentro de una transacción: turnos intactos y futuros, cada uno sigue siendo de
  quien era y nadie queda con dos turnos solapados. Si no se cumple → `VOIDED` y se explica.
- Aprueba administración o un responsable que vea a las dos personas, nunca alguien que participe en el cambio.
- Para elegir compañero, `GET /shift-swaps/candidates?shiftId=` devuelve a los compañeros activos (no inspección) con si
  están libres a esa hora y sus turnos publicados futuros de ±7 días (solo para este fin).
- Avisos: `SHIFT_SWAP_REQUESTED` al compañero, `SHIFT_SWAP_PENDING` a quien aprueba, `SHIFT_SWAP_RESULT` (rechazado por
  el compañero, aprobado o no aprobado) a quien corresponda.

## Disponibilidad
- Cada persona marca cuándo **no está disponible**: un día entero o unas horas de un día, con nota opcional. Las ve
  y las borra ella; quien supervisa ve las de su gente.
- El cuadrante del responsable lo muestra en cada celda, y al asignar un turno encima avisa (no lo impide: manda quien
  planifica).
- Sin repeticiones semanales en esta versión.
