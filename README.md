# Bolsillo

Aplicación de finanzas personales en español, instalable como PWA. HTML, CSS y JavaScript, con Firebase Authentication y Cloud Firestore. Separada del catálogo DEV3D. Configuración de la consola y reglas: [FIREBASE.md](FIREBASE.md).

## Abrir en el ordenador

Con Node.js instalado:

```sh
npm start
```

Abre http://localhost:4174. En PowerShell con scripts bloqueados utiliza `npm.cmd start` o `node server.cjs`. No abras index.html mediante file://: los módulos y el modo sin conexión requieren un servidor.

## Qué incluye

- Resumen mensual con disponible variable y margen sin asignar.
- Ingresos previstos y movimientos de ingreso.
- Gastos fijos recurrentes con mes de inicio, fin opcional y día de pago.
- Presupuestos mensuales por categoría para gastos variables.
- Préstamos con cuota, TIN y capital pendiente; registro de pagos separando amortización de capital.
- Objetivos con saldo inicial, fecha opcional y aportaciones.
- Crear, editar y eliminar movimientos; filtros mensuales y por tipo.
- Copia JSON y restauración validada con confirmación.
- Demo opcional con datos ficticios. La aplicación empieza vacía.
- Registro, inicio de sesión, verificación de correo y recuperación de contraseña.
- Datos privados por usuario, sincronización entre dispositivos y detección de conflictos al editar.
- Cuenta compartida para dos personas: saldo inicial, invitación por correo, aportaciones de cada uno, gastos y devoluciones. Saldo acumulado sin presupuestos por categoría.
- Instalación móvil. Con la app abierta, lectura de lo cargado si se pierde la conexión; guardar requiere conexión.

## Cómo calcula

Todos los importes internos son céntimos enteros. El resumen es una **previsión mensual**, no un saldo bancario. No hay cuentas ni conciliación bancaria.

Los ingresos del resumen son el mayor entre el ingreso previsto y los ingresos registrados ese mes. Si cobras menos de lo previsto, ajusta el plan. Cada fijo o préstamo reserva el mayor entre su cuota prevista y los pagos vinculados del mes. Los pagos parciales mantienen la reserva pendiente y los excesos aumentan el coste. Las cuotas ya liquidadas dejan de reservarse el mes siguiente; los días 29–31 deben interpretarse como fin de mes cuando no existan.

En **En común**, el saldo registrado es el saldo inicial más aportaciones e ingresos menos gastos. El sobrante pasa al mes siguiente. Las categorías de gasto son etiquetas opcionales, sin presupuestos ni límites. Las aportaciones se atribuyen a una de las dos personas y se descuentan automáticamente de su disponible personal una sola vez. Ambos pueden registrar la aportación del otro, sin poder leer ni escribir su documento financiero privado. Las copias personales no duplican esos movimientos derivados. Si antes guardabas alquiler/comida comunes en tu plan personal, retira esos pagos para evitar duplicarlos al registrar las aportaciones.

El disponible variable = ingresos − fijos − cuotas − ahorro reservado − gastos variables registrados − aportaciones a cuentas comunes. El margen sin asignar descuenta además el resto de cada presupuesto variable: se reserva el mayor entre el límite de cada categoría y lo gastado. El ahorro reserva el mayor entre la cantidad prevista y las aportaciones registradas ese mes, sin duplicarlas. Si las cuentas compartidas no han terminado de cargar o fallan, se oculta el disponible para no mostrarlo sin descontar las aportaciones.

Los planes se heredan del último mes con plan anterior o igual al seleccionado. Editar un plan crea una versión en ese mes; no altera planes anteriores. Los fijos y préstamos son registros recurrentes compartidos: editar sus importes cambia la previsión de todos los meses en los que estén activos. Para un cambio de tarifa conservando historia, termina el fijo anterior y crea otro con el nuevo mes de inicio.

El capital del préstamo disminuye solo por el principal de pagos registrados. La propuesta de principal estima intereses como saldo × TIN / 12: confirma el importe en tu recibo. No calcula TAE, comisiones ni calendarios bancarios. Los objetivos muestran las aportaciones acumuladas de todas las fechas. No hay cargos automáticos ni pagos anuales automáticos en esta versión.

## Privacidad y copias

Los datos se guardan en Cloud Firestore bajo `users/{uid}/private/finances`. Las reglas exigen sesión con correo verificado y coincidencia de uid. Solo se permite leer ese documento y crear/actualizar con revisión incremental; listados y otras rutas se deniegan. **Hay que publicar firestore.rules antes de usar datos reales**: el código del navegador no sustituye las reglas del servidor.

Las cuentas comunes usan `households/{householdId}` (metadatos y dos miembros como máximo) y `households/{householdId}/private/finances` (saldo inicial y movimientos). `householdInvites/{id}` contiene las invitaciones al correo verificado; aceptarlas une exactamente a esa persona y consume la invitación en una operación atómica. Las consultas filtran por pertenencia o correo. No se comparten presupuestos, ingresos, préstamos ni objetivos personales. Los miembros pueden modificar el historial común; no hay auditoría inmutable ni salida/expulsión de miembros en esta versión.

Firestore usa caché solo en memoria; los datos financieros de las cuentas no se guardan en localStorage ni IndexedDB. La autenticación se conserva durante la sesión de la pestaña, también al recargar; al cerrar la pestaña o la app tendrás que entrar de nuevo. Cerrar sesión vacía datos y formularios. En dispositivos compartidos, cierra sesión al terminar. Las contraseñas las gestiona Firebase Authentication.

La copia JSON exportada contiene datos sin cifrar: guárdala de forma privada y no la subas a GitHub. Si existe la copia local `bolsillo-v1` de la primera versión, no se adopta ni se sube automáticamente. En Ajustes puedes descargarla, importarla explícitamente a la cuenta actual o eliminarla. Al importar, restaurar, cargar demo o reiniciar se reemplazan los datos de esa cuenta en todos sus dispositivos, previa confirmación.

Cada guardado es una transacción con revisión esperada; si otro dispositivo cambió los datos desde que abriste el formulario, el guardado se rechaza para que revises la nueva versión. Esta primera implementación admite un documento financiero por cuenta de hasta 700.000 bytes de JSON UTF-8. Al superar ese tamaño se impide guardar y se recomienda exportar y reducir historial; para volúmenes mayores se debe migrar a documentos por movimiento.

La conexión usa long polling de Firestore para soportar redes que retienen respuestas en streaming. Cada fase inicial (sesión o primera lectura) tiene un límite de espera de 12 segundos: si no responde, se muestra un error con Reintentar y Salir y volver a entrar, sin dar por vacíos los datos ni guardarlos encima. Reintentar renueva el token de sesión, cancela suscripciones anteriores y descarta intentos obsoletos. La respuesta tardía de una lectura válida puede recuperar la vista automáticamente.

## Publicar en otro repositorio de GitHub

1. Crea un repositorio vacío, por ejemplo `bolsillo`, en tu cuenta.
2. Desde esta carpeta, conecta el repositorio y envía el código:

```sh
git remote add origin https://github.com/TU_USUARIO/bolsillo.git
git push -u origin main
```

3. En **Settings → Pages → Build and deployment**, selecciona **GitHub Actions**. Si el primer flujo falló por no estar Pages configurado, ejecútalo de nuevo desde Actions.
4. El flujo publica solo los archivos de la aplicación. La dirección será `https://TU_USUARIO.github.io/bolsillo/`.

Todas las rutas son relativas para soportar repositorios de proyecto. Al cambiar archivos del shell, incrementa la versión de caché en sw.js. En móvil, abre esa dirección y elige «Instalar» / «Añadir a pantalla de inicio». La instalación y el teclado deben comprobarse en un teléfono real; la emulación de escritorio no verifica esos comportamientos.

## Verificación

```sh
npm test
```

Las pruebas Node cubren el motor financiero y el estado de cuentas. Para las reglas instala las dependencias con `npm ci`, inicia Firestore Emulator en el puerto 8080 con proyecto `demo-bolsillo` y ejecuta `npm run test:rules`. También se ejecutan en GitHub Actions con Java 21 y Firebase CLI.

`npm run test:browser` requiere el servidor local, Auth Emulator en 9099, Firestore Emulator en 8080, Playwright y Edge instalados. Admite `PLAYWRIGHT_MODULE` y `BROWSER_CHANNEL`. Intercepta únicamente el módulo cliente en el navegador de pruebas para conectar el SDK real a emuladores; bloquea las APIs de producción. Comprueba registro/verificación, recuperación, 320/390/768/1440 px, operaciones financieras, copia/restauración, sincronización de dos dispositivos, conflictos, desconexión y cambio de Alice a Bob sin mezclar datos. Las capturas quedan en test-results, excluido del repositorio.

`npm run test:browser:shared` comprueba en dos sesiones la creación e invitación a una cuenta común, cancelación y aceptación, aportaciones desiguales, pagos sin presupuestos, devoluciones, saldo arrastrado, edición/borrado, cálculo personal sin duplicados, conflictos y modo desconectado. Se ejecuta con el mismo servidor y emuladores.

`node tests/browser-connection.cjs` simula un SDK bloqueado y una lectura sin respuesta; comprueba el límite de espera, el reintento, la salida de sesión y las capturas móvil/escritorio. No requiere emuladores. Para diagnosticar la incidencia de conexión también se ha comprobado el acceso a la web real con una cuenta temporal, eliminada al terminar y sin crear movimientos financieros.
