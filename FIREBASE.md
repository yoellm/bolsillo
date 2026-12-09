# Activar las cuentas de Bolsillo

Proyecto configurado: **gastos-920ef**. La configuración web y Firebase SDK 13.4.0 ya están integrados. La API key de configuración web es pública; la protección de los datos depende de Authentication y las reglas de Firestore.

## Estado de esta instalación

Configurado el 9 de diciembre de 2026: acceso por correo y contraseña activo, dominio `yoellm.github.io` autorizado, base Firestore `(default)` creada y reglas personales/compartidas publicadas. Firebase CLI creó la base en su ubicación predeterminada `nam5` (Estados Unidos), con nivel gratuito habilitado. No se han creado usuarios ni movimientos de prueba en producción. Los pasos de configuración de abajo quedan como referencia para nuevas instalaciones o cambios futuros.

## 1. Activar correo y contraseña

Abre [Authentication](https://console.firebase.google.com/project/gastos-920ef/authentication/providers), pulsa Empezar si aparece y habilita **Correo electrónico/contraseña**. No hace falta activar el acceso mediante enlace de correo ni Google. El registro de usuarios se hace desde Bolsillo; no necesitas crear sus cuentas a mano.

En Authentication → Configuración → Dominios autorizados, añade `yoellm.github.io`, sin `https://` ni `/bolsillo`. Para pruebas locales puedes añadir `localhost`. El dominio Firebase de la configuración se conserva.

## 2. Crear Cloud Firestore

Abre [Firestore Database](https://console.firebase.google.com/project/gastos-920ef/firestore), pulsa **Crear base de datos**, elige la edición Standard y el identificador `(default)`. Usa el modo de producción para empezar con acceso cerrado. Elige la región que prefieras para tus datos. La aplicación no utiliza Realtime Database ni Storage.

## 3. Publicar las reglas de privacidad

En Firestore → Reglas, reemplaza el contenido por [firestore.rules](firestore.rules) y pulsa **Publicar**. No añadas un `allow read, write: if true` ni otras reglas generales que abran el acceso.

Las reglas permiten a un usuario con correo verificado acceder a sus datos personales en `users/SU_UID/private/finances`, sin poder leer los de otro usuario. También puede consultar las cuentas de `households` en las que es miembro y sus movimientos comunes. Las invitaciones solo se pueden leer por quien las envió y el correo verificado al que van dirigidas. Los campos, el tamaño del contenido y la revisión incremental se comprueban al escribir. La estructura financiera del JSON se valida en el cliente.

Si actualizas otra instalación que aún tenga las reglas anteriores, vuelve a reemplazarlas por el archivo completo actualizado y pulsa Publicar. Sin las nuevas reglas no se pueden cargar las cuentas compartidas ni incluir sus aportaciones en el disponible personal. En este proyecto las reglas actualizadas ya se han publicado.

Si usas Firebase CLI con una cuenta que administre este proyecto, también puedes publicar las reglas y desactivar el índice innecesario del JSON:

```sh
firebase deploy --only firestore --project gastos-920ef
```

Este comando no publica la web: la web se publica por GitHub Pages. La configuración de índices incluida solo excluye `payload` de índices; no hacen falta índices compuestos para leer documentos por uid.

## 4. Entrar

Abre [Bolsillo](https://yoellm.github.io/bolsillo/), crea una cuenta, abre el correo de verificación y regresa a la app para pulsar **Ya he verificado mi correo**. Entra con esa misma cuenta desde otro dispositivo para ver sus datos. Otra cuenta comienza con sus propias finanzas vacías.

En Ajustes puedes importar de forma explícita una copia de la versión antigua. No se migra automáticamente para evitar asociar datos locales al usuario equivocado.

## 5. Compartir una cuenta con tu pareja

1. En **En común**, una persona crea la cuenta indicando nombre, saldo inicial y fecha desde la que se empieza a registrar. No se crean cuentas bancarias reales.
2. Pulsa **Invitar a mi pareja** e introduce el correo con el que la otra persona entra en Bolsillo.
3. La otra persona entra con ese correo verificado, abre **En común** y pulsa **Aceptar invitación**. La invitación aparece dentro de la app; no se envía un email automático.
4. Los dos podéis registrar aportaciones (indicando de quién son), gastos y otros ingresos/devoluciones. La cuenta admite dos miembros. El propietario puede cancelar una invitación pendiente o sustituirla antes de que se acepte.

El saldo es inicial + aportaciones + otros ingresos − gastos, arrastrando el sobrante entre meses. No hay presupuestos por categoría. Cada aportación reduce el disponible de la persona que la hizo una sola vez; los gastos comunes no se añaden a sus gastos personales. Las aportaciones se calculan al leer las cuentas compartidas y no se copian al documento privado del otro miembro.

Las finanzas personales siguen privadas incluso después de aceptar la invitación. Ambos miembros pueden editar y eliminar movimientos comunes; no es un sistema de auditoría inmutable. Esta versión no incluye salida, expulsión de miembros ni borrado de la cuenta compartida. Los datos personales se pueden reiniciar sin borrar la cuenta común. La descarga común exporta sus movimientos por separado de las copias personales.

## Comprobaciones y límites

El registro, la verificación y la recuperación se han probado contra Auth Emulator, sin crear cuentas de prueba en el proyecto real. Las reglas se han comprobado contra Firestore Emulator con tres identidades, invitaciones, aceptación/cancelación atómicas, consultas restringidas y accesos anónimos/no verificados. También se han probado sesiones, aislamiento y sincronización con el SDK real en navegador, y el flujo de dos personas registrando gastos comunes sin duplicar salidas personales.

Las pruebas con emuladores no publican reglas ni habilitan servicios; el despliegue de producción es una operación separada y su estado se registra arriba. Las sesiones son por pestaña y los datos financieros solo se mantienen en memoria en el navegador: se requiere conexión para iniciar sesión, cargar o guardar. Se detectan conflictos, pero no se mezclan automáticamente ediciones simultáneas.

Referencias: [configurar Firebase Web](https://firebase.google.com/docs/web/setup), [cuentas con contraseña](https://firebase.google.com/docs/auth/web/password-auth), [reglas por identidad](https://firebase.google.com/docs/firestore/security/rules-conditions), [persistencia de sesión](https://firebase.google.com/docs/auth/web/auth-state-persistence).
