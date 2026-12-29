# 4. Secretos generados al arrancar

**Contexto.** El sistema debe arrancar con un solo comando y sin credenciales escritas en el repositorio. Un `.env` con valores de ejemplo incumple lo segundo; exigir que se rellene a mano incumple lo primero.

**Decisión.** El contenedor `secrets-init` genera valores aleatorios la primera vez y copia a un volumen por servicio solo los que ese servicio usa. Las aplicaciones leen `NOMBRE` o el archivo indicado en `NOMBRE_FILE`.

**Consecuencias.** Un clon limpio funciona sin configurar nada y en AWS el mismo código recibe los valores desde Secrets Manager. Los secretos viven en volúmenes de Docker: quien controle el host puede leerlos.
