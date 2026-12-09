# Bolsillo

## Platform
web

Aplicación personal instalable para gestionar gastos fijos y variables, ingresos, préstamos y ahorro. Uso habitual desde un móvil; también disponible en escritorio. Sin conexión bancaria. Firebase Authentication con correo verificado y Firestore con documento privado por uid. Sesiones por pestaña, caché financiera solo en memoria y exportación JSON. La publicación es independiente del catálogo DEV3D.

El disponible es una previsión mensual, no un saldo bancario. Todos los cálculos usan céntimos enteros. Los pagos vinculados no duplican reservas. Los meses heredan el último plan anterior. La demo es explícita y requiere confirmación si se carga.

Las operaciones requieren sesión verificada y conexión. Los cambios se sincronizan entre dispositivos y detectan conflictos por revisión. Cerrar sesión limpia los datos visibles. La copia local antigua se conserva para migración explícita, sin asignarse automáticamente a ningún usuario. La privacidad requiere publicar las reglas del servidor.

La cuenta compartida admite dos miembros con invitación al correo verificado. Se gestiona por saldo inicial, aportaciones, gastos y devoluciones; no exige presupuestos por categoría. El saldo sobrante se arrastra. Cada aportación se descuenta solo en el resumen de su aportante, sin volver a cargarle los gastos comunes. Los documentos personales de la pareja siguen siendo privados.

## Uso cotidiano y nómina

La pareja pide una interfaz más sencilla y visual: cuatro destinos, acciones claras y categorías con iconos. Las herramientas avanzadas son secundarias; el registro rápido de gasto común necesita solo importe y, opcionalmente, categoría/concepto.

El periodo por defecto comienza el día 26 y termina el 25 siguiente. La clave mensual identifica el mes en el que termina el periodo: noviembre 26 y diciembre 10 pertenecen a diciembre. Se puede ajustar el día habitual entre 1 y 28, por persona y por cuenta común. Las fechas originales nunca cambian. No se detecta el cobro bancario ni se mueve automáticamente el periodo cuando el día real varía: se ajusta el día configurado.

La tarjeta se gestiona solo mediante el recibo mensual, no compra por compra, según elección del usuario. Hay recibos fijos, recibos variables con importe pendiente o estimación y préstamos de la cuenta común. Un recibo desconocido se conserva como desconocido, no como cero; el pago real sustituye a su reserva. El capital de préstamos comunes solo disminuye al registrar la parte de capital pagada.

La sugerencia de ahorro es orientativa y basada en dinero recibido (personal) o saldo registrado (común), pagos conocidos, gasto diario estimado y colchón configurable. Se bloquea con recibos desconocidos, datos insuficientes o posible necesidad de fondos de la cuenta común. No realiza transferencias ni garantiza dinero disponible futuro.
