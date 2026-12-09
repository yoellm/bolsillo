# Bolsillo

## Platform
web

Aplicación personal instalable para gestionar gastos fijos y variables, ingresos, préstamos y ahorro. Uso habitual desde un móvil; también disponible en escritorio. Sin conexión bancaria. Firebase Authentication con correo verificado y Firestore con documento privado por uid. Sesiones por pestaña, caché financiera solo en memoria y exportación JSON. La publicación es independiente del catálogo DEV3D.

El disponible es una previsión mensual, no un saldo bancario. Todos los cálculos usan céntimos enteros. Los pagos vinculados no duplican reservas. Los meses heredan el último plan anterior. La demo es explícita y requiere confirmación si se carga.

Las operaciones requieren sesión verificada y conexión. Los cambios se sincronizan entre dispositivos y detectan conflictos por revisión. Cerrar sesión limpia los datos visibles. La copia local antigua se conserva para migración explícita, sin asignarse automáticamente a ningún usuario. La privacidad requiere publicar las reglas del servidor.

La cuenta compartida admite dos miembros con invitación al correo verificado. Se gestiona por saldo inicial, aportaciones, gastos y devoluciones; no exige presupuestos por categoría. El saldo sobrante se arrastra. Cada aportación se descuenta solo en el resumen de su aportante, sin volver a cargarle los gastos comunes. Los documentos personales de la pareja siguen siendo privados.
