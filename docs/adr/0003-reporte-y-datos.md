# 3. El worker tiene sus propios datos y responde el reporte por HTTP

**Contexto.** El reporte podría calcularlo el worker leyendo las tablas de la API, pero eso acopla los dos servicios al mismo esquema: cualquier cambio en la API rompería el worker.

**Decisión.** El worker mantiene su copia de las tareas, construida solo con eventos, en su propia base y con su propio usuario. La API le pide el reporte por HTTP interno, con un token y un tiempo límite de 3 segundos.

**Consecuencias.** Cada servicio cambia su esquema libremente y el contrato entre ambos es explícito (`contracts/`). El reporte va ligeramente por detrás de las tareas, y la copia solo conoce lo que le llegó por eventos.

**Descartado.** Base compartida (acoplamiento); pedir el reporte por la cola y que el cliente consulte después (más complejo para una respuesta que tarda milisegundos).
