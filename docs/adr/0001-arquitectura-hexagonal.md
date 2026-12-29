# 1. Arquitectura hexagonal dentro de NestJS

**Contexto.** La prueba evalúa SOLID y patrones. NestJS ya trae inyección de dependencias, pero por sí solo no evita que las reglas de negocio acaben mezcladas con decoradores y consultas.

**Decisión.** `domain/` y `application/` son TypeScript sin dependencias; los módulos de NestJS conectan puertos con adaptadores mediante `useFactory`. ESLint prohíbe los imports que rompan la regla. SQL con Kysely en lugar de un ORM, para que las transacciones se vean.

**Consecuencias.** Los casos de uso se prueban sin infraestructura y se distingue qué es del framework y qué es propio. A cambio hay más archivos y el cableado de los módulos es manual. Para un CRUD que nunca crezca sería demasiado.

**Descartado.** Servicios de NestJS con TypeORM inyectado directamente: menos código, pero las reglas quedan atadas al ORM.
