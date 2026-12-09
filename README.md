# Bolsillo

Aplicación de finanzas personales en español, instalable como PWA. HTML, CSS y JavaScript sin dependencias de producción. Separada del catálogo DEV3D.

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
- Funcionamiento sin conexión tras la primera visita, iconos e instalación móvil.

## Cómo calcula

Todos los importes internos son céntimos enteros. El resumen es una **previsión mensual**, no un saldo bancario. No hay cuentas ni conciliación bancaria.

Los ingresos del resumen son el mayor entre el ingreso previsto y los ingresos registrados ese mes. Si cobras menos de lo previsto, ajusta el plan. Cada fijo o préstamo reserva el mayor entre su cuota prevista y los pagos vinculados del mes. Los pagos parciales mantienen la reserva pendiente y los excesos aumentan el coste. Las cuotas ya liquidadas dejan de reservarse el mes siguiente; los días 29–31 deben interpretarse como fin de mes cuando no existan.

El disponible variable = ingresos − fijos − cuotas − ahorro reservado − gastos variables registrados. El margen sin asignar descuenta además el resto de cada presupuesto variable: se reserva el mayor entre el límite de cada categoría y lo gastado. El ahorro reserva el mayor entre la cantidad prevista y las aportaciones registradas ese mes, sin duplicarlas.

Los planes se heredan del último mes con plan anterior o igual al seleccionado. Editar un plan crea una versión en ese mes; no altera planes anteriores. Los fijos y préstamos son registros recurrentes compartidos: editar sus importes cambia la previsión de todos los meses en los que estén activos. Para un cambio de tarifa conservando historia, termina el fijo anterior y crea otro con el nuevo mes de inicio.

El capital del préstamo disminuye solo por el principal de pagos registrados. La propuesta de principal estima intereses como saldo × TIN / 12: confirma el importe en tu recibo. No calcula TAE, comisiones ni calendarios bancarios. Los objetivos muestran las aportaciones acumuladas de todas las fechas. No hay cargos automáticos, pagos anuales automáticos ni sincronización entre dispositivos en esta versión.

## Privacidad y copias

Los datos quedan en localStorage del navegador, sin enviarse a un servidor. No hay inicio de sesión ni cifrado local. Cualquier persona con acceso al perfil del navegador podría verlos. El archivo JSON exportado también contiene datos sin cifrar. Exporta copias periódicamente; borrar datos del navegador elimina la información. No subas tus copias financieras a GitHub.

La aplicación tiene una clave de almacenamiento propia. Si publicas varias copias bajo el mismo origen de GitHub Pages, compartirán localStorage. Un cambio de dominio u origen requiere exportar y restaurar la copia.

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

Pruebas del motor financiero mediante Node. `node tests/browser.cjs` ejecuta la comprobación Playwright con el servidor iniciado; requiere Playwright y Edge instalados. Admite `PLAYWRIGHT_MODULE` y `BROWSER_CHANNEL` para otras instalaciones. Comprueba 320, 390, 768 y 1440 px, operaciones reales, persistencia, copia/restauración y modo sin conexión. Las capturas se guardan en test-results, excluido del repositorio.
