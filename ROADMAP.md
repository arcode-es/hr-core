# Hoja de ruta / Roadmap

**Español** · [English](#english)

Hacia dónde va HR-Core. Es orientativa: cambia según lo que pida la gente que lo usa. Propón ideas y vota las de
otros en [Discussions → Ideas](https://github.com/arcode-es/hr-core/discussions/categories/ideas); cada punto
tiene su incidencia para comentar o ayudar.

Publicamos una versión **cada mes** como mínimo (arreglos y mejoras pequeñas) y una con funciones nuevas cuando
estén listas. Los cambios de cada una están en el [CHANGELOG](CHANGELOG.md).

## 1.1 · Para todo el mundo ✓

Publicada el 29 de noviembre de 2026 ([cambios](CHANGELOG.md)).

- Interfaz, manifiesto de la app instalable y manuales en inglés ([#11](https://github.com/arcode-es/hr-core/issues/11), [#12](https://github.com/arcode-es/hr-core/issues/12), [#13](https://github.com/arcode-es/hr-core/issues/13)).
- Más idiomas, empezando por los que pida la comunidad ([#9](https://github.com/arcode-es/hr-core/issues/9)).
- Documentación como web (GitHub Pages), con buscador.

## 1.2 · Más seguro y más cómodo ✓

Publicada el 2 de diciembre de 2026 ([cambios](CHANGELOG.md)).

- **Doble factor (TOTP)** para administración y responsables ([#15](https://github.com/arcode-es/hr-core/issues/15)).
- **Informes PDF en inglés** ([#37](https://github.com/arcode-es/hr-core/issues/37)).
- **Calendario suscribible (iCal)** de turnos y ausencias para el móvil o Outlook ([#17](https://github.com/arcode-es/hr-core/issues/17)).
- **Caducidad de documentos y formaciones**: reconocimientos médicos, prevención de riesgos, carnés ([#35](https://github.com/arcode-es/hr-core/issues/35)).
- **Cambio de turnos entre compañeros y disponibilidad** ([#36](https://github.com/arcode-es/hr-core/issues/36)).
- **Canal de denuncias** (Ley 2/2023, empresas de 50 o más personas) ([#34](https://github.com/arcode-es/hr-core/issues/34)).
- **Lectura automática de tickets (OCR)** con un motor que funcione en el propio servidor ([#16](https://github.com/arcode-es/hr-core/issues/16)).

## 1.3 · Para gestorías y para construir encima

- **Compensar horas extra con descanso y reglas de convenio** ([#39](https://github.com/arcode-es/hr-core/issues/39)).
- **Registro retributivo y brecha salarial** (RD 902/2020) ([#38](https://github.com/arcode-es/hr-core/issues/38)).
- **API pública** con claves por empresa y documentación OpenAPI ([#18](https://github.com/arcode-es/hr-core/issues/18)).
- **Webhooks**: avisar a otras herramientas cuando alguien ficha, pide una ausencia o firma un documento ([#19](https://github.com/arcode-es/hr-core/issues/19)).
- **Servidor MCP** sobre esa misma API, para gestionar los RR. HH. desde la IA de cada empresa (Claude, ChatGPT…) ([#40](https://github.com/arcode-es/hr-core/issues/40)).
- Exportación directa a programas de nóminas habituales en España ([#20](https://github.com/arcode-es/hr-core/issues/20)).

## 2.0 · Una base para tu herramienta de RR. HH.

- **Módulos**: añadir funciones propias (evaluaciones, formación, onboarding…) sin tocar el núcleo.
- Guía y plantilla para crear un módulo.
- Ajustes de normativa por país (registro de jornada, festivos, textos legales).

---

## English

Where HR-Core is heading. It is a guide, not a promise: it changes with what users ask for. Suggest ideas and vote
on others' in [Discussions → Ideas](https://github.com/arcode-es/hr-core/discussions/categories/ideas); every item
has an issue where you can comment or help.

We ship a release **every month** at least (fixes and small improvements), plus feature releases when they are
ready. Every change is listed in the [CHANGELOG](CHANGELOG.md).

### 1.1 · For everyone ✓

Released on 29 November 2026 ([changes](CHANGELOG.md)).

- English UI, installable-app manifest and user guides ([#11](https://github.com/arcode-es/hr-core/issues/11), [#12](https://github.com/arcode-es/hr-core/issues/12), [#13](https://github.com/arcode-es/hr-core/issues/13)).
- More languages, starting with the ones the community asks for ([#9](https://github.com/arcode-es/hr-core/issues/9)).
- Documentation as a website (GitHub Pages), with search.

### 1.2 · Safer and easier ✓

Released on 2 December 2026 ([changes](CHANGELOG.md)).

- **Two-factor authentication (TOTP)** for admins and managers ([#15](https://github.com/arcode-es/hr-core/issues/15)).
- **Reports in English** ([#37](https://github.com/arcode-es/hr-core/issues/37)).
- **Subscribable calendar (iCal)** of shifts and time off for phones or Outlook ([#17](https://github.com/arcode-es/hr-core/issues/17)).
- **Document and training expiry**: medical check-ups, health and safety, licences ([#35](https://github.com/arcode-es/hr-core/issues/35)).
- **Shift swaps between colleagues and availability** ([#36](https://github.com/arcode-es/hr-core/issues/36)).
- **Whistleblowing channel** (Spanish Law 2/2023, companies with 50+ people) ([#34](https://github.com/arcode-es/hr-core/issues/34)).
- **Automatic receipt reading (OCR)** with an engine that runs on your own server ([#16](https://github.com/arcode-es/hr-core/issues/16)).

### 1.3 · For payroll providers and for building on top

- **Overtime as time off and collective agreement rules** ([#39](https://github.com/arcode-es/hr-core/issues/39)).
- **Pay register and gender pay gap** (RD 902/2020) ([#38](https://github.com/arcode-es/hr-core/issues/38)).
- **Public API** with per-company keys and OpenAPI documentation ([#18](https://github.com/arcode-es/hr-core/issues/18)).
- **Webhooks** to notify other tools when someone clocks in, requests leave or signs a document ([#19](https://github.com/arcode-es/hr-core/issues/19)).
- **MCP server** on top of that API, to manage HR from each company's own AI assistant (Claude, ChatGPT…) ([#40](https://github.com/arcode-es/hr-core/issues/40)).
- Direct export to common Spanish payroll software ([#20](https://github.com/arcode-es/hr-core/issues/20)).

### 2.0 · A foundation for your HR tool

- **Modules**: add your own features (reviews, training, onboarding…) without touching the core.
- A guide and template to build a module.
- Per-country rules (working-time records, public holidays, legal texts).
