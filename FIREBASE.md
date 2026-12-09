# Activar las cuentas de Bolsillo

Proyecto configurado: **gastos-920ef**. La configuración web y Firebase SDK 13.4.0 ya están integrados. La API key de configuración web es pública; la protección de los datos depende de Authentication y las reglas de Firestore.

## 1. Activar correo y contraseña

Abre [Authentication](https://console.firebase.google.com/project/gastos-920ef/authentication/providers), pulsa Empezar si aparece y habilita **Correo electrónico/contraseña**. No hace falta activar el acceso mediante enlace de correo ni Google. El registro de usuarios se hace desde Bolsillo; no necesitas crear sus cuentas a mano.

En Authentication → Configuración → Dominios autorizados, añade `yoellm.github.io`, sin `https://` ni `/bolsillo`. Para pruebas locales puedes añadir `localhost`. El dominio Firebase de la configuración se conserva.

## 2. Crear Cloud Firestore

Abre [Firestore Database](https://console.firebase.google.com/project/gastos-920ef/firestore), pulsa **Crear base de datos**, elige la edición Standard y el identificador `(default)`. Usa el modo de producción para empezar con acceso cerrado. Elige la región que prefieras para tus datos. La aplicación no utiliza Realtime Database ni Storage.

## 3. Publicar las reglas de privacidad

En Firestore → Reglas, reemplaza el contenido por [firestore.rules](firestore.rules) y pulsa **Publicar**. No añadas un `allow read, write: if true` ni otras reglas generales que abran el acceso.

Las reglas permiten a un usuario con correo verificado acceder únicamente a `users/SU_UID/private/finances`. Nadie puede listar las cuentas ni acceder al documento de otro uid. Los campos, el tamaño del contenido y la revisión incremental se comprueban al escribir. La estructura financiera se valida en el cliente; el documento solo afecta a su propietario.

Si usas Firebase CLI con una cuenta que administre este proyecto, también puedes publicar las reglas y desactivar el índice innecesario del JSON:

```sh
firebase deploy --only firestore --project gastos-920ef
```

Este comando no publica la web: la web se publica por GitHub Pages. La configuración de índices incluida solo excluye `payload` de índices; no hacen falta índices compuestos para leer documentos por uid.

## 4. Entrar

Abre [Bolsillo](https://yoellm.github.io/bolsillo/), crea una cuenta, abre el correo de verificación y regresa a la app para pulsar **Ya he verificado mi correo**. Entra con esa misma cuenta desde otro dispositivo para ver sus datos. Otra cuenta comienza con sus propias finanzas vacías.

En Ajustes puedes importar de forma explícita una copia de la versión antigua. No se migra automáticamente para evitar asociar datos locales al usuario equivocado.

## Comprobaciones y límites

El registro, la verificación y la recuperación se han probado contra Auth Emulator, sin crear cuentas de prueba en el proyecto real. Las reglas se han comprobado contra Firestore Emulator con dos identidades y accesos anónimos/no verificados. También se han probado sesiones, aislamiento y sincronización con el SDK real en navegador.

Estas pruebas no publican reglas ni habilitan servicios en tu proyecto. Hasta completar los pasos anteriores, no des por activada la privacidad del servidor ni la sincronización de producción. Las sesiones son por pestaña y los datos financieros solo se mantienen en memoria en el navegador: se requiere conexión para iniciar sesión, cargar o guardar. Se detectan conflictos, pero no se mezclan automáticamente ediciones simultáneas.

Referencias: [configurar Firebase Web](https://firebase.google.com/docs/web/setup), [cuentas con contraseña](https://firebase.google.com/docs/auth/web/password-auth), [reglas por identidad](https://firebase.google.com/docs/firestore/security/rules-conditions), [persistencia de sesión](https://firebase.google.com/docs/auth/web/auth-state-persistence).
