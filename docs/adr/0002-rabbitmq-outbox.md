# 2. RabbitMQ con outbox y consumidor idempotente

**Contexto.** Guardar la tarea y publicar el evento son dos sistemas distintos. Si se publica después de guardar y el proceso cae en medio, el evento se pierde; si se publica antes, puede anunciarse algo que no se guardó.

**Decisión.** El evento se guarda en la tabla `outbox` en la misma transacción que la tarea. Un proceso lo publica y lo marca cuando el broker confirma. El consumidor registra cada `event_id` en la misma transacción que aplica su efecto. Cada evento lleva el estado completo y la versión de la tarea, así que el orden de llegada no importa.

**Consecuencias.** No se pierden eventos aunque el broker esté caído. Puede haber duplicados, que el consumidor descarta. Hay un retraso de hasta medio segundo y dos tablas que habrá que limpiar.

**Descartado.** Publicar directo desde el caso de uso (pierde eventos); Redis como cola (la confirmación y las colas de fallidos habría que construirlas); Kafka (desproporcionado para este volumen).
