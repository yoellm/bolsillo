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
- Préstamos personales y comunes con total pendiente, cuota mensual y último periodo; saldo orientativo corregible sin perder los pagos registrados.
- Objetivos con saldo inicial, fecha opcional y aportaciones.
- Crear, editar y eliminar movimientos; filtros mensuales y por tipo.
- Copia JSON y restauración validada con confirmación.
- Demo opcional con datos ficticios. La aplicación empieza vacía.
- Registro, inicio de sesión, verificación de correo y recuperación de contraseña.
- Datos privados por usuario, sincronización entre dispositivos y detección de conflictos al editar.
- Cuenta compartida para dos personas: saldo inicial, invitación por correo, aportaciones de cada uno, gastos y devoluciones. Saldo acumulado sin presupuestos por categoría.
- Interfaz cotidiana con cuatro apartados y registro rápido por iconos: comida, luz, agua, móvil y alquiler. Opciones avanzadas en Más y secciones desplegables.
- Periodos de nómina a nómina, con el día real de cada cobro. La cabecera muestra las fechas reales del intervalo.
- Recibos variables, tarjeta de crédito como recibo mensual y préstamos comunes, con importes desconocidos o estimados y pagos reales sin duplicados.
- Sugerencia orientativa de ahorro que deja gasto habitual hasta el siguiente cobro previsto y colchón configurable.
- Guía de primeros pasos en Mi mes y En común, que se tacha sola y se puede ocultar (`setupDone`), y una página Cómo funciona en Más.
- Instalación móvil. Con la app abierta, lectura de lo cargado si se pierde la conexión; guardar requiere conexión.

## Cómo calcula

Todos los importes internos son céntimos enteros. El resumen personal es una **previsión por periodo de nómina**, no un saldo bancario. No hay conexión ni conciliación bancaria.

### El periodo de nómina

El periodo personal empieza el día en que se cobra la nómina y termina el día antes de la siguiente. Al añadir un ingreso se indica si es la nómina; el movimiento guarda en `payroll` el periodo que abre (el de inicio habitual más cercano). Ejemplo: cobros el 28/12 y el 29/01 → `2027-01` abarca 28/12–28/01. Corregir la fecha del movimiento o desmarcarlo recalcula el periodo; las pagas extra se guardan como «Otro ingreso» y no abren ninguno.

El día habitual (26 por defecto, 1–28, en Más → Mi nómina) solo estima el próximo cobro y se usa en los periodos sin nómina marcada. Si la siguiente nómina se retrasa, el periodo sigue abierto hasta 14 días después del día habitual; pasado ese margen se aplica el día habitual. En Mi nómina se pueden marcar cobros anteriores (los 12 últimos ingresos): los meses sin marcar conservan sus fechas.

La cuenta común mantiene un día fijo (Cuándo empieza el mes), porque cada persona puede cobrar un día distinto. Las aportaciones se asignan por periodo y no por fecha: `period` permite que una transferencia hecha el día del cobro cuente para el mes siguiente, y se descuenta una sola vez del disponible personal. Un cargo bancario que se registra a mano en un recibo personal sigue contando por su fecha.

Los ingresos del resumen son el mayor entre el ingreso previsto y los ingresos registrados ese mes. Si cobras menos de lo previsto, ajusta el plan. Cada fijo o préstamo reserva el mayor entre su cuota prevista y los pagos vinculados del mes. Los pagos parciales mantienen la reserva pendiente y los excesos aumentan el coste. Las cuotas ya liquidadas dejan de reservarse el mes siguiente; los días 29–31 deben interpretarse como fin de mes cuando no existan.

En **En común**, el disponible es una previsión: saldo inicial más aportaciones e ingresos menos gastos registrados y recurrentes conocidos. El sobrante del plan pasa al mes siguiente, incluidas las aportaciones automáticas y los cargos recurrentes anteriores sin movimiento bancario. Si faltan importes antiguos, se señala que el saldo está incompleto y se bloquea el ahorro positivo. Las categorías de gasto son etiquetas opcionales, sin presupuestos ni límites. Las aportaciones se atribuyen a una de las dos personas y se descuentan automáticamente de su disponible personal una sola vez. Ambos pueden registrar la aportación del otro, sin poder leer ni escribir su documento financiero privado. Las copias personales no duplican esos movimientos derivados. Si antes guardabas alquiler/comida comunes en tu plan personal, retira esos pagos para evitar duplicarlos al registrar las aportaciones.

El disponible variable = ingresos − fijos − cuotas − ahorro reservado − gastos variables registrados − aportaciones a cuentas comunes. El margen sin asignar descuenta además el resto de cada presupuesto variable: se reserva el mayor entre el límite de cada categoría y lo gastado. El ahorro reserva el mayor entre la cantidad prevista y las aportaciones registradas ese mes, sin duplicarlas. Si las cuentas compartidas no han terminado de cargar o fallan, se oculta el disponible para no mostrarlo sin descontar las aportaciones.

Los planes se heredan del último mes con plan anterior o igual al seleccionado. Editar un plan crea una versión en ese mes; no altera planes anteriores. Los fijos y préstamos son registros recurrentes compartidos: editar sus importes cambia la previsión de todos los meses en los que estén activos. Para un cambio de tarifa conservando historia, termina el fijo anterior y crea otro con el nuevo mes de inicio.

El saldo de los préstamos es orientativo: las cuotas registradas reducen el saldo declarado. Los préstamos antiguos conservan su TIN para la estimación interna, sin pedirlo en el formulario. Puedes corregir el total pendiente con el de tu banco; no calcula TAE, comisiones ni calendarios bancarios. Los objetivos muestran las aportaciones acumuladas de todas las fechas. Los cargos recurrentes se incluyen automáticamente en la previsión; no se ejecutan transferencias bancarias ni pagos reales. No se modelan pagos anuales automáticos.

### Recibos, tarjeta y préstamos comunes

En Recibos y tarjeta (personal) o Recibos, tarjeta y préstamos (común) se añaden pagos recurrentes. Un importe vacío se guarda como `null`: no se considera un pago de cero euros. Los recibos variables y la tarjeta pueden tener una estimación habitual y un importe específico para cada periodo en `periodAmounts`. Un cero explícito significa que ese periodo no hay cargo. El pago real se vincula al recibo; no se resta de nuevo la reserva que ya cubría ese pago.

La tarjeta se registra solo como recibo mensual. No introduzcas además cada compra de esa tarjeta como salida de la misma cuenta: eso duplicaría el gasto. Las compras que se registran normalmente son salidas efectivas de la cuenta.

Los préstamos comunes se crean como tipo Préstamo y sus cuotas salen del saldo común. El total pendiente declarado se puede corregir con el saldo real del banco. Los cargos bancarios vinculados son opcionales; no es necesario marcar cada cuota como pagada. Los préstamos personales están en Más → Pagos de cada mes. Si un pago tiene historial no se borra su definición: se puede dejar de prever a partir del periodo siguiente para conservar los vínculos históricos. No se modelan comisiones, revolving, pagos a plazos de tarjeta ni liquidación detallada compra por compra.

### Recomendación de ahorro

No usa un porcentaje fijo de los ingresos. Parte del disponible previsto común, o de los ingresos realmente registrados en el periodo personal, y descuenta los pagos conocidos. Estima el gasto variable restante mediante hasta tres periodos previos con registros; si no existen, usa la media diaria del periodo actual tras tener al menos siete días. Respeta los límites variables personales si ya los habías definido. Se resta un colchón configurable, inicialmente 100 €. Si no hay datos suficientes o hay pagos sin importe, no propone una cantidad positiva.

En el caso personal, si la cuenta común puede necesitar más fondos para pagos/gasto previsto, también se detiene la sugerencia. Si solo hay gastos comunes registrados, la estimación personal sin gasto variable propio se presenta como tal y pide revisar si faltan otros gastos. El ahorro previamente reservado ya está descontado: una nueva sugerencia sería adicional. No se mueve dinero ni se añade ahorro automáticamente.

Son estimaciones con información manual, no una garantía de que se pueda gastar/ahorrar ese importe: faltarán gastos si no se registran. El enfoque de separar ingresos, obligaciones, variables e imprevistos sigue la explicación de [Finanzas para Todos](https://www.finanzasparatodos.es/como-elaborar-un-presupuesto); las fórmulas, el mínimo de observación y el colchón son decisiones de esta aplicación, no una fórmula oficial de esa fuente.

## Privacidad y copias

Los datos se guardan en Cloud Firestore bajo `users/{uid}/private/finances`. Las reglas exigen sesión con correo verificado y coincidencia de uid. Solo se permite leer ese documento y crear/actualizar con revisión incremental; listados y otras rutas se deniegan. **Hay que publicar firestore.rules antes de usar datos reales**: el código del navegador no sustituye las reglas del servidor.

Las cuentas comunes usan `households/{householdId}` (metadatos y dos miembros como máximo) y `households/{householdId}/private/finances` (saldo inicial y movimientos). `householdInvites/{id}` contiene las invitaciones al correo verificado; aceptarlas une exactamente a esa persona y consume la invitación en una operación atómica. Las consultas filtran por pertenencia o correo. No se comparten presupuestos, ingresos, préstamos ni objetivos personales. Los miembros pueden modificar el historial común; no hay auditoría inmutable ni salida/expulsión de miembros en esta versión.

La envoltura Firestore admite `schema: 1` y `schema: 2` al leer; los nuevos guardados usan `schema: 2`. Las reglas impiden volver a una envoltura anterior. Esto evita que una pestaña antigua reescriba datos nuevos perdiendo vínculos de recibos o capital amortizado. Tras esta actualización, ambos miembros deben recargar la página. El formato JSON exportado mantiene `version: 1` con campos opcionales nuevos, por lo que las copias anteriores siguen siendo importables.

Firestore usa caché solo en memoria; los datos financieros de las cuentas no se guardan en localStorage ni IndexedDB. La sesión se conserva en el dispositivo al cerrar la app hasta pulsar Cerrar sesión. Si al entrar se quita «Mantener la sesión abierta», dura hasta cerrar la pestaña. `node tests/browser-session.cjs` lo comprueba con el SDK real, un perfil de navegador temporal y respuestas de acceso simuladas. Cerrar sesión vacía datos y formularios. En dispositivos compartidos, cierra sesión al terminar. Las contraseñas las gestiona Firebase Authentication.

La copia JSON exportada contiene datos sin cifrar: guárdala de forma privada y no la subas a GitHub. Si existe la copia local `bolsillo-v1` de la primera versión, no se adopta ni se sube automáticamente. En Ajustes puedes descargarla, importarla explícitamente a la cuenta actual o eliminarla. Al importar, restaurar, cargar demo o reiniciar se reemplazan los datos de esa cuenta en todos sus dispositivos, previa confirmación.

Cada guardado es una transacción con revisión esperada; si otro dispositivo cambió los datos desde que abriste el formulario, el guardado se rechaza para que revises la nueva versión. Esta primera implementación admite un documento financiero por cuenta de hasta 700.000 bytes de JSON UTF-8. Al superar ese tamaño se impide guardar y se recomienda exportar y reducir historial; para volúmenes mayores se debe migrar a documentos por movimiento.

La conexión usa long polling de Firestore para soportar redes que retienen respuestas en streaming. Cada fase inicial (sesión o primera lectura) tiene un límite de espera de 12 segundos: si no responde, se muestra un error con Reintentar y Salir y volver a entrar, sin dar por vacíos los datos ni guardarlos encima. Reintentar renueva el token de sesión, cancela suscripciones anteriores y descarta intentos obsoletos. La respuesta tardía de una lectura válida puede recuperar la vista automáticamente.

Los módulos y estilos del cliente llevan una versión de URL común para evitar mezclar archivos antiguos con nuevos al actualizar. Antes de publicar cambios de cliente, ejecuta `npm run release:client -- 8` (o el siguiente número): actualiza importaciones, HTML y caché del service worker. Se mantienen los nombres de archivo para GitHub Pages; los parámetros `?v=` invalidan la caché HTTP. La versión de esta entrega es 35. El `id` del manifiesto es `/bolsillo/`: no lo cambies a `./`, que se resuelve contra el dominio y choca con otras aplicaciones del mismo GitHub Pages.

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

`npm run test:browser:guide` comprueba la guía inicial, la ayuda y los filtros. `npm run test:browser:payday` comprueba con fecha simulada adelantos, retrasos, pagas extra y correcciones de nómina; solo necesita el servidor local. Con `BOLSILLO_MEMORY=1`, las pruebas browser, payroll, recurring, planning e history usan datos en memoria (`tests/helpers/memory-client.js`) y tampoco necesitan emuladores.

`npm run test:browser:shared` comprueba en dos sesiones la creación e invitación a una cuenta común, cancelación y aceptación, aportaciones desiguales, pagos sin presupuestos, devoluciones, saldo arrastrado, edición/borrado, cálculo personal sin duplicados, conflictos y modo desconectado. Se ejecuta con el mismo servidor y emuladores.

`node tests/browser-connection.cjs` simula un SDK bloqueado y una lectura sin respuesta; comprueba el límite de espera, el reintento, la salida de sesión y las capturas móvil/escritorio. No requiere emuladores. Para diagnosticar la incidencia de conexión también se ha comprobado el acceso a la web real con una cuenta temporal, eliminada al terminar y sin crear movimientos financieros.

`node tests/browser-payroll.cjs` comprueba la navegación de cuatro destinos, registro rápido, nómina y gastos que cruzan el mes natural, cambio al día 28, tarjeta mensual, recibos pendientes/estimados/reales, cuotas y capital de préstamo común, edición de recibos personales, reserva sin doble cargo y sugerencia de ahorro. Requiere los mismos emuladores que el resto de pruebas de navegador.


Puedes editar un movimiento desde Mi mes (Editar), Movimientos o tocando la fila en En común. Los gastos fijos admiten un último periodo inclusivo: una compra en tres cuotas se registra como fijo y deja de reservarse después del tercer periodo, sin crear un préstamo. Los periodos siguen el día de nómina configurado, no necesariamente el mes natural.

Pagos de cada mes muestra los cargos incluidos automáticamente en el periodo; no requiere marcarlos como pagados. Tocar un cargo abre el importe de ese periodo, Este mes no se cobra y Usar importe habitual. Los cambios se guardan en periodAmounts y no alteran el importe habitual ni otros periodos. Si ya hay movimientos reales vinculados, se conservan; el total es el mayor entre el cargo previsto y lo registrado, evitando duplicados.

Mi mes y En común muestran Gasto del periodo, con el detalle Ya registrado y Recurrentes previstos. Excluye ahorro y aportaciones comunes del gasto personal, mostradas aparte. Los importes desconocidos se señalan y no se tratan como cero confirmado.

En común → Mi aportación permite definir una aportación recurrente para cada persona, con importe habitual, inicio y fin opcional. Se incluyen automáticamente como entrada común y salida de esa persona. Cada periodo permite reducirla, dejarla a cero o recuperar el habitual. Cambiar el habitual crea una versión desde el periodo seleccionado, conservando el pasado. Las aportaciones manuales de esa persona en ese periodo sustituyen hasta su importe previsto; los excesos se suman como entrada adicional. No se realizan transferencias reales.

En Más → Pagos de cada mes hay una sola lista con gastos fijos, recibos, tarjeta y préstamos personales. Tocar uno ajusta solo ese periodo o cambia su importe habitual; Fuera de este mes muestra los que han terminado o aún no empiezan. Los gastos fijos y préstamos creados con versiones anteriores se conservan en `fixed` y `loans`; los nuevos se guardan en `commitments`.


### Préstamos comunes con aportaciones extra

En En común → Pagos de casa, pulsa Añadir préstamo a medias: el formulario abre ya como préstamo y con el reparto al 50 % elegido. También puedes abrir Pagos de casa y añadir o editar un préstamo. En Cómo cubrís esta cuota, elige Aportaciones extra al 50 %. Requiere que ambas personas sean miembros de la cuenta. Cada cuota genera dos aportaciones extra vinculadas al préstamo, además de las habituales; cada persona ve solo su salida personal. El cargo de la cuota sigue en la cuenta común una sola vez. El formulario muestra lo que aporta cada persona. Si la cuota tiene un céntimo impar, lo cubre la primera persona de la lista.

Cambiar u omitir una cuota solo ese periodo ajusta también las dos aportaciones extra. Terminan al finalizar el préstamo o cuando ya no queda cuota activa. Activar o desactivar el reparto se aplica desde el periodo elegido y conserva el historial anterior. Las transferencias registradas cubren primero la aportación habitual y después los extras, para reconciliar también una transferencia que incluya ambos importes sin duplicarla. Las aportaciones son previsiones de la app; no se ejecutan transferencias reales.


### Fechas, primera cuota y amortizaciones

Los préstamos, comunes o personales, piden la fecha de la primera cuota: puede ser futura y hasta entonces no se descuenta nada (aparecen en Empiezan más adelante). Una primera cuota distinta, por ejemplo de apertura, se guarda en `periodAmounts` del primer mes.

El total pendiente baja al vencer cada cuota (`paymentRemaining`), desde `balanceDate`: el día en que se escribió o corrigió. Los préstamos sin ese dato cuentan desde el 30/12/2026. Con interés anual solo baja la parte de capital; sin él, la cuota entera. Un cargo registrado sustituye a la cuota de ese mes. Sin fecha final, el préstamo termina al llegar a cero y la última cuota se ajusta; con fecha final, manda la fecha.

Con dos personas en la cuenta, los préstamos nuevos se reparten a medias salvo que se elija la cuenta de casa. Pagarlo a medias cambia uno ya apuntado desde la primera cuota o desde un mes (`setFunding`).

Eliminar (también en las aportaciones temporales) pregunta el motivo: por error lo borra de todos los meses y conserva los cargos reales como gastos sueltos; si ya no se paga, solo lo quita desde el mes siguiente. Tarjeta, recibo o préstamo, junto a Añadir gasto, abre el alta en ambas pantallas. Una tarjeta se da de alta solo con el nombre. Cada pago sin importe se pregunta en la pantalla principal y un toque abre ese pago para poner el importe o indicar que no hay recibo.

He amortizado parte reduce la cuota o el plazo desde el mes elegido. Los meses anteriores conservan su cuota. La nueva cuota o el nuevo final son una estimación proporcional, sin intereses, que se corrige con el dato del banco. El importe puede descontarse de la cuenta, repartirse a medias o no descontarse. Se guarda en `amortizations`; si queda a cero, el préstamo se marca `settled` y conserva su historial.

Los préstamos personales antiguos de `loans` se leen como pagos de `commitments` y se guardan así con el siguiente cambio.

### Mes de la cuenta común

En En común → Ajustes de la cuenta → Cuándo empieza el mes se elige entre un día fijo y la primera nómina de los dos (`startWithPayroll`). En ese caso cada persona publica en `payrolls` solo su identificador y el día en que cobra, nunca el importe; manda la fecha más temprana de cada mes. La app lo actualiza al abrirse y al registrar una nómina (`syncPayrolls`).

Con `resetMonthly`, cada mes empieza a 0. Sin él, pasa al mes siguiente solo lo que sobró; si los gastos superan lo apuntado, la diferencia (`shortfall`) se avisa y no se resta. El saldo inicial admite cualquier fecha pasada: los movimientos anteriores quedan como historial y los posteriores vuelven a contar (`moveOpening`).

### Recomendación de ahorro y compras

«Mi mes» propone cuánto ahorrar (`savingAdvice`): a lo disponible le resta el gasto habitual hasta cobrar, los recibos sin importe estimados con los tres meses anteriores (`guessPending`), lo que pueda faltar en la cuenta común y el colchón. Sin historial propone como mucho el 10 % de lo cobrado y la mitad de lo libre.

`spending.js` agrupa las compras por categoría y las compara con el mes anterior a los mismos días. Los pagos se ordenan por su día de cobro (`chargeDate`).

### Plan para quitar préstamos

Más → Quitarme los préstamos (`debt-plan.js`) reúne los préstamos propios y los comunes y simula mes a mes cuotas, intereses y adelantos. Compara empezar por el más pequeño con empezar por el de más interés. Las cuotas liberadas pasan al siguiente; la parte de la cuenta común solo se usa en préstamos comunes. La cantidad mensual sale de `savingAdvice` o de `debtPlan.monthly`; `lump` vale solo durante `lumpMonth`. «¿Y si metes más dinero?» (`tryDebts`) compara cualquier cantidad, mensual o de una vez, con pagar solo las cuotas; no guarda nada hasta elegirla. Por defecto (`debtPlan.way` distinto de `monthly`) el plan guarda en el objetivo `debt-pot` y paga un préstamo entero cuando llega (`simulateDebts` con `save`); `goal.spent` lleva lo ya usado. La comisión sale de `commitment.fee` (%) o, sin dato, de `earlyFee`: 1 %, o 0,5 % en el último año, sin superar los intereses pendientes. `rateKnown` distingue un préstamo al 0 % de uno sin interés apuntado. Es orientativo. En una cuenta de dos personas, `openLoans` deja cada préstamo común en tu mitad (`half`; `total` es lo que debéis entre los dos) y supone que la otra persona pone lo mismo. Pagarlo con `pot-half` gasta solo tu mitad de lo guardado; la otra persona ve en Mi mes un aviso para apuntar la suya, que queda en `debtPlan.halves`.

### Gastos habituales y pagos cercanos

`everyday.js` muestra bajo Añadir gasto las compras repetidas al menos dos veces en 90 días (`habits`, máximo tres); al tocar una solo se pide el importe. Al abrir Mi mes o En común se avisa de los pagos sin cobrar que tocan hoy o en los tres días siguientes (`dueSoon`). No son notificaciones del móvil: solo se ven con la app abierta.

### Cuenta de ahorro personal

Más → Ahorro permite a cada persona configurar su cuenta privada: nombre, saldo actual con fecha y aportación prevista por nómina. El saldo actual es un punto de partida; las aportaciones a ahorro registradas después se suman, incluidas las vinculadas a objetivos. Se recuerdan los movimientos del mismo día que ya estaban incluidos en el saldo introducido, evitando sumarlos dos veces al actualizarlo. Los saldos iniciales de objetivos no se suman a la cuenta: son distribuciones por finalidad.

La estimación muestra el cierre del periodo actual y los cierres 3, 6 y 12 periodos posteriores. Usa la aportación configurada, descontando lo que ya se ha registrado para ese periodo; no incluye intereses ni garantiza que los ingresos permitan mantener el ritmo. Los periodos antiguos sin transferencias registradas no se convierten en saldo real. La reserva personal de ahorro es el mayor entre el presupuesto, el plan activo de la cuenta y el ahorro registrado: no se descuentan tres veces. Registrar una aportación directa no exige crear un objetivo.

### Compras que corresponden a un recurrente

Al añadir un gasto, selecciona el recurrente al que corresponde (personal o común). Se guarda el movimiento vinculado con reconcile y el total real del periodo sustituye a su previsión. Permite, por ejemplo, pagar menos por comida del perro en oferta. Las compras de tarjeta siguen registrándose solo como recibo mensual; los préstamos se gestionan por su cuota. Editar o borrar el último gasto vinculado recalcula el periodo; sin un movimiento que sustituya la previsión vuelve a aplicarse el habitual.

### Previsión, simulación y comprobación

En Mi mes → Pagos de cada mes, Qué cambia en mi próxima nómina muestra pagos que terminan y cambios conocidos, incluyendo las cuentas comunes accesibles, sin suponer futuros ingresos no registrados. En En común → Pagos de casa, Qué cambia el mes que viene ofrece la previsión de esa cuenta. Probar otra aportación calcula el efecto personal y común sobre una copia: solo Aplicar solo este mes guarda el cambio, con control de conflictos habitual. Los extras se mantienen aparte y las transferencias ya registradas se conservan.

Comprobar saldo con el banco compara el saldo introducido con el plan hasta esa fecha, incluyendo solo los cargos y aportaciones previstos que ya vencen. Se guarda la última comprobación; no se sustituye el saldo inicial ni se generan ajustes ficticios. Los recibos sin importe hacen que la comparación sea incompleta.

### Aportaciones extra temporales independientes

En En común → Lo que ponéis → Poner un extra unos meses se configuran nombre, importe total por periodo, una persona o ambas al 50 %, primer periodo y último incluido. No requieren un préstamo. Se añaden a la aportación habitual, permiten ajustar u omitir solo un periodo y terminan automáticamente tras el último. Se ven en Lo que ponéis y en los movimientos automáticos de cada periodo.


La recomendación de ahorro personal puede esperar si falta historial de gasto variable de la cuenta común, aunque sus recurrentes ya estén descontados. El aviso distingue este caso de los recibos sin importe y dirige a la cuenta correspondiente. No se pide marcar automáticamente los recurrentes como pagados.

Cuando el service worker recibe una versión nueva, la app muestra Actualizar. La recarga es explícita y exige guardar o cerrar el formulario abierto. Se comprueban actualizaciones al abrir la app y al volver a ella, evitando reutilizar una copia HTTP antigua del worker.


Mi mes muestra lo que queda, cuánto supone al día hasta el próximo cobro previsto, y los últimos movimientos. De dónde sale este número, Pagos de cada mes, Transferencias a cuentas comunes y Ahorro se despliegan al tocarlos. Las transferencias distinguen aportación habitual, extras y registradas; Prevista indica un plan de la app, no una transferencia ejecutada.
