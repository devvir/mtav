```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

# Ingeniería del sistema {#cap-ingenieria}

_Este capítulo profundiza en las decisiones de ingeniería que sostienen la aplicación: con qué tecnologías está construida y por qué (§@sec-stack); cómo está organizada (§@sec-arquitectura); cómo se mantiene el sorteo como una pieza independiente (§@sec-capa-sorteo); cómo se resuelven la autorización y el aislamiento entre cooperativas (§@sec-autorizacion) y cómo los datos cruzan del *backend* al *frontend* (§@sec-recursos)[; cómo la misma aplicación se entrega en variantes (§@sec-variantes); cómo está construido el Asistente (§@sec-asistente); cómo se prueba (§@sec-pruebas), cómo llega cada versión a los servidores (§@sec-entrega) y qué registros guarda la plataforma (§@sec-registros)]{.nuevo}; y, al cierre, los principios de diseño que atraviesan todo lo anterior (§@sec-patrones). Los Capítulos @cap-intro y @cap-funcional se dirigen a cualquier lector; este se dirige a quien quiera entender cómo está construida la aplicación. El detalle de referencia (el esquema de datos, los modelos matemáticos, los diagramas) se remite a los apéndices._


## El stack tecnológico {#sec-stack}

Esta sección presenta las tecnologías sobre las que está construida la plataforma y, sobre todo, el porqué de cada elección.

### Panorama general {#sec-panorama}

[Sección reescrita (noviembre de 2026): el frontend pasó de Vue a React y Mantine, y las versiones y bibliotecas son las de la reescritura; los criterios de elección (#18) se mantienen]{.rev #rev-n-stack}

MTAV en línea es un **monolito**: un único proyecto que contiene el *backend*, en PHP con Laravel, y el *frontend*, en React con TypeScript, unidos por Inertia.js sin una API intermedia. Los datos viven en MariaDB; las actualizaciones en tiempo real salen de un servidor WebSocket propio, Reverb; y todo —en desarrollo y en producción— corre en contenedores de Docker. Las piezas se presentan a continuación en ese orden.

::: nuevo
La elección de cada pieza respondió a tres criterios generales. Primero, que fuera **software libre**: sin costos de licencia, de modo que MTAV pueda desplegarse y difundirse sin ataduras. Segundo, que fuera una tecnología **madura y con una comunidad amplia**: documentación abundante, soporte sostenido en el tiempo y un ecosistema de paquetes que resuelve los problemas habituales, lo que además facilita que otra persona pueda retomar el proyecto. Tercero, que fuera una herramienta que el autor ya **conocía en profundidad**, para concentrar el esfuerzo en el dominio —el sorteo, las preferencias, los roles— y no en el aprendizaje de la tecnología. [#18: criterios generales de elección del stack]{.rev #rev-18}
:::

**Laravel 13 (PHP 8.5).**[^laravel] Laravel (s.f.) es un *framework* maduro y de alta productividad que reduce al mínimo el trabajo repetitivo de infraestructura: trae resueltos, listos para usar, casi todos los problemas transversales que MTAV necesita —ruteo, un ORM (Eloquent) para hablar con la base de datos, autenticación, autorización basada en políticas, migraciones de esquema, validación, colas de trabajos en segundo plano y difusión de eventos en tiempo real—, evitando así reimplementar cimientos que ya son estándar de la industria. Su principio de "convención sobre configuración" y su amplio ecosistema hacen, además, que el código resulte predecible para cualquier desarrollador que lo retome.

**React 19 y Mantine 9 (con TypeScript).**[^react] React (s.f.) organiza la interfaz en componentes —unidades pequeñas y cohesivas que se combinan y reutilizan— y la mantiene sincronizada con el estado de forma declarativa: se describe *qué* mostrar, no *cómo* actualizar la pantalla paso a paso. Mantine aporta la biblioteca de componentes —campos, diálogos, menús, calendarios, notificaciones— con la accesibilidad incluida de fábrica (navegación por teclado, foco, atributos ARIA), sobre la que MTAV define sus propios componentes y sus *tokens* de diseño (§@sec-accesibilidad). TypeScript agrega la verificación de tipos para detectar errores antes de ejecutar el código. La elección de React, y de Mantine sobre él, responde al tercer criterio: el autor ya había construido con ambos, para otro proyecto, un sistema de diseño —componentes, *tokens* y un laboratorio de interfaz— que MTAV incorpora como sistema de diseño propio, con su paleta y su marca.

**Inertia.js 3.**[^inertia] Inertia.js (s.f.) es la pieza que une el *backend* y el *frontend*, y su elección es una de las decisiones de arquitectura centrales del proyecto. Permite una experiencia de página única (SPA) —navegación fluida, con AJAX— sin tener que construir ni mantener una API separada (REST o GraphQL) entre ambos extremos. Una API desacoplada habría duplicado esfuerzo y superficie de error: serialización explícita de cada recurso, versionado, autenticación aparte, y un ruteo y manejo de estado espejados en el cliente. Con Inertia, los controladores de Laravel devuelven directamente componentes de React con sus datos; el servidor sigue siendo la única fuente de verdad y desaparece la capa intermedia. El compromiso —un acoplamiento estrecho entre *frontend* y *backend*— es aceptable para una aplicación relativamente simple, con volúmenes de tráfico modestos.

**MariaDB 12.**[^mariadb] MariaDB es una bifurcación (*fork*) de MySQL completamente de código abierto, con buen rendimiento y robustez. Su naturaleza relacional y de **esquema estricto** acompaña deliberadamente las decisiones de diseño del modelo de datos (véase el Apéndice A): claves foráneas y restricciones que hacen cumplir la integridad de la información en la propia base, y no solo en la aplicación. Sus garantías transaccionales (ACID) importan para operaciones que deben ocurrir de forma atómica, como la escritura de la asignación del sorteo. Que sea libre y sin costo de licencia responde, además, al primer criterio.

**Laravel Reverb.**[^reverb] Para las actualizaciones en tiempo real, MTAV usa Reverb, un servidor WebSocket propio integrado de forma nativa con el sistema de difusión de Laravel. Se optó por **autoalojarlo** en lugar de depender de un servicio externo de pago (como Pusher o Ably) por tres motivos: no introduce una dependencia externa ni un costo recurrente, mantiene los datos dentro de la propia infraestructura —relevante para la privacidad de la información de los cooperativistas— y otorga control total sobre el servicio. Es la pieza que habilita la naturaleza compartida y en tiempo real descrita en el Capítulo @cap-intro.

**Docker.**[^docker] Todo el entorno de desarrollo —PHP, servidor web, base de datos, servidor de tiempo real y compilación de recursos— corre en contenedores de Docker. Esto brinda paridad entre desarrollo y producción (elimina el clásico "en mi máquina funciona"), reproducibilidad y una puesta en marcha sencilla, y aísla cada servicio del sistema anfitrión. Coordinar a mano varios servicios y varios entornos —desarrollo, pruebas automatizadas, pruebas de navegador— sería una fuente permanente de fricción para quien retome el proyecto, de modo que la infraestructura se trató como parte del producto: los servicios se definen una sola vez, los **entornos** se arman componiéndolos, aislados entre sí, y un único comando, `./mtav`, unifica toda la operación —desde un clon limpio, `mtav up` deja la aplicación funcionando—. Esta capa se detalla en el Apéndice I. Para producción, la aplicación completa se construye como **una única imagen**, que la Sección @sec-entrega describe.

**Bibliotecas y herramientas de apoyo.** Alrededor de ese núcleo, el proyecto se apoya en un conjunto de piezas auxiliares, cada una con un rol puntual. Entre ellas:

- **Vite**[^vite] — empaquetado y servidor de desarrollo del *frontend*, con recarga en caliente.
- **Laravel Echo**[^echo] — cliente que recibe, en el navegador, los eventos en tiempo real emitidos por Reverb.
- **Ziggy**[^ziggy] — expone las rutas de Laravel al *frontend*, evitando duplicar las URL.
- **dnd-kit**[^dndkit] — arrastrar y soltar accesible, con el que las familias ordenan sus preferencias.
- **Tabler Icons**[^tabler] — el juego de íconos de la interfaz.
- **Laravel Socialite**[^socialite] — inicio de sesión con Google, además del correo y contraseña (Apéndice B).
- **web-push**[^webpush] — notificaciones en los dispositivos por el estándar Web Push (§@sec-notificaciones).
- **SDK de Anthropic**[^anthropic] — la conexión del Asistente con el modelo de lenguaje que lo responde (§@sec-foro-chat).
- **`php-ffmpeg`**[^phpffmpeg] — procesamiento de medios (miniaturas, audio y video).
- **Pruebas (*testing*):** Pest (*backend*, y la suite de navegador mediante su complemento sobre Playwright) y Vitest con Testing Library (*frontend*).[^testing]
- **Calidad de código:** Pint (estilo de PHP), PHPStan (vía Larastan), ESLint, Prettier y la verificación de tipos de TypeScript, que corren en la integración continua, y PHP Insights, que corre en la máquina del desarrollador antes de cada *push*.[^calidad]

Las pruebas y la calidad se tratan en la Sección @sec-pruebas; la entrega continua, en la Sección @sec-entrega.

[^laravel]: Laravel: https://laravel.com
[^react]: React: https://react.dev — Mantine: https://mantine.dev — TypeScript: https://www.typescriptlang.org
[^inertia]: Inertia.js: https://inertiajs.com
[^mariadb]: MariaDB: https://mariadb.org
[^docker]: Docker: https://www.docker.com
[^frankenphp]: FrankenPHP: https://frankenphp.dev
[^reverb]: Laravel Reverb: https://reverb.laravel.com
[^vite]: Vite: https://vite.dev
[^echo]: Laravel Echo: https://laravel.com/docs/broadcasting
[^ziggy]: Ziggy: https://github.com/tighten/ziggy
[^dndkit]: dnd-kit: https://dndkit.com
[^tabler]: Tabler Icons: https://tabler.io/icons
[^socialite]: Laravel Socialite: https://laravel.com/docs/socialite
[^webpush]: web-push (minishlink/web-push): https://github.com/web-push-libs/web-push-php
[^anthropic]: Anthropic SDK for PHP: https://github.com/anthropics/anthropic-sdk-php
[^phpffmpeg]: PHP-FFMpeg: https://github.com/PHP-FFMpeg/PHP-FFMpeg
[^testing]: Pest: https://pestphp.com — Playwright: https://playwright.dev — Vitest: https://vitest.dev — Testing Library: https://testing-library.com
[^calidad]: PHPStan: https://phpstan.org — PHP Insights: https://phpinsights.com — Laravel Pint: https://laravel.com/docs/pint — ESLint: https://eslint.org — Prettier: https://prettier.io

## Arquitectura de la aplicación {#sec-arquitectura}

[Sección reescrita (noviembre de 2026): el frontend es React; áreas de la aplicación, colas y actualizaciones en vivo, sistema de diseño]{.rev #rev-n-arquitectura}

Como se vio en la Sección @sec-stack, MTAV en línea es un **monolito *full-stack***: *backend* y *frontend* en un único proyecto, unidos por Inertia.js, sin una API intermedia y con el servidor como única fuente de verdad. Esta sección describe cómo está organizado ese monolito: las capas del *backend*, las áreas de la aplicación, cómo viajan las listas, cómo una acción se separa de sus efectos, y el sistema de diseño del *frontend*.

**Capas.** El *backend* se organiza en capas con responsabilidades separadas: la capa HTTP (controladores, *form requests* de validación y políticas de autorización), una capa de **servicios** que concentra la lógica de dominio (por ejemplo, `LotteryService` para el sorteo, `FamilyService` para las familias, `ChatService` para el chat), y los modelos Eloquent que median el acceso a la base de datos. Los controladores son delgados: reciben la petición, delegan en un servicio y devuelven una respuesta.

**Áreas.** La aplicación se organiza en cinco áreas, cada una con sus controladores, sus páginas y su marco: la **pública** (la portada, las guías y las preguntas frecuentes, la página de privacidad, el inicio y el registro); la de la **cuenta** (los proyectos de la persona, sus notificaciones, su perfil y sus preferencias); **un proyecto**, bajo `/projects/{proyecto}/…`, para todos los que participan en él; **su configuración**, bajo `manage/`, para sus administradores; y la **consola** de la plataforma, bajo `/admin`, para los superadministradores. Un proyecto tiene un solo juego de páginas, el mismo para todos: los administradores encuentran en ellas sus herramientas —agregar unidades o familias, dibujar el plano, ejecutar el sorteo— que quedan ocultas para usuarios regulares.

**Listas.** Una lista —de personas, de familias, de unidades, de eventos— llega entera al navegador mientras no supera los doscientos elementos, y allí se busca, se filtra y se ordena, sin depender del servidor. Por encima de ese tamaño, el servidor pagina y aplica la búsqueda y los filtros (`config/lists.php`). Los elementos individuales de una lista (una persona, una familia, una unidad, un evento, un archivo) se abren en un diálogo modal.

**Acciones y efectos.** Un principio transversal es la separación entre una acción y sus efectos. Los modelos que una página muestra anuncian sus cambios con un evento de Laravel (`ProjectChanged`), que Reverb difunde por WebSocket a los navegadores conectados; una notificación recién creada emite `NotificationSent` y encola el aviso a los dispositivos; un mensaje de chat emite `MessageSent`. El sorteo, por ejemplo, es ajeno a la interfaz: al completarse una ejecución, el cambio de estado se anuncia por sí solo al canal del proyecto, y la página del sorteo se actualiza en todos los navegadores abiertos sin que el motor conozca esa página.

**Colas (*queues*).** Lo que no debe demorar la respuesta corre en colas, atendidas por trabajadores separados: la cola principal (la resolución del sorteo, el correo), la de tiempo real (los avisos a los dispositivos, las actualizaciones en vivo) y la del Asistente (sus respuestas). Un servidor de WebSockets caído nunca hace fallar la acción que debía difundir: las actualizaciones en vivo son un complemento, no una dependencia.

**Actualizaciones en vivo.** Los modelos anuncian sus cambios al canal del proyecto, y cada página declara qué recursos muestra: cuando otro usuario —u otra pestaña de la misma persona— cambia uno de ellos, la página vuelve a pedir solo esa parte. Cada petición lleva la identidad de su conexión WebSocket, y un cambio se anuncia a todas las páginas abiertas menos a la que lo hizo. Una página que vuelve de una conexión perdida se recarga una vez, para refrescar lo que pudo haber perdido.

**Diseño atómico.** El *frontend* tiene un sistema de diseño propio (`resources/js/design`): el tema de cada paleta, los *tokens* (colores, espaciados, radios) de los que todo componente toma su aspecto, y los componentes compartidos —paneles, cifras, estados, avatares— de los que se componen las páginas, de modo que ninguna página contenga componentes propios. Un **laboratorio de interfaz**, en la consola, muestra cada componente en cada uno de sus estados y en cada tema, para revisarlos en un solo lugar.


## El sorteo como capa independiente {#sec-capa-sorteo}

El módulo del sorteo está diseñado como una **capa casi portátil**, deliberadamente desacoplada del resto de la aplicación. Tres decisiones lo hacen posible.

Primero, el sorteo se resuelve detrás de una interfaz de **estrategia** (`SolverInterface`): los distintos *solvers* —el basado en GLPK para producción, y otros auxiliares (aleatorio y de prueba)— son intercambiables y se seleccionan por configuración. El motor del sorteo depende de la interfaz, no de un *solver* concreto, de modo que el algoritmo puede sustituirse sin tocar el resto del sistema. La ventaja es triple: **facilidad de prueba** (las pruebas usan *solvers* deterministas), **extensibilidad** (incorporar un nuevo enfoque, como la programación por restricciones propuesta por Fierro (2024; véase Rossi, van Beek y Walsh, 2006), es agregar un *solver*) y **claridad** (el algoritmo queda aislado).

Segundo, el motor del sorteo (`LotteryOrchestrator`) opera sobre **datos crudos** (listas de identificadores), no sobre modelos Eloquent. El acoplamiento con el resto de la aplicación es mínimo: la lógica de asignación recibe [familias, unidades y preferencias]{.quitado}[participantes, ítems y rankings, agrupados]{.nuevo} como estructuras simples, y devuelve asignaciones, sin conocer la base de datos ni el *framework*. Esta independencia es lo que permitió, entre otras cosas, medir el algoritmo de forma aislada (§@sec-resultados). [Nov. 2026: el motor se generalizó y tiene dos anfitriones]{.rev #rev-n-capa-sorteo}

::: nuevo
Tercero, abstracción del dominio de MTAV: el motor (`app/Services/Lottery`) conoce solo dos conjuntos genéricos —**participantes**, que reciben, e **ítems**, que se reparten—, resueltos por **grupos**; que en MTAV los participantes sean familias, los ítems unidades y los grupos tipos de vivienda es una traducción que hace un **anfitrión** (`LotteryHost`): el servicio del sorteo de un proyecto, o el de un sorteo abierto (§@sec-variantes). El anfitrión determina de dónde proviene el manifiesto de una ejecución y qué se hace con su resultado; el ciclo de la ejecución —inicio, resolución en segundo plano, retención, publicación o fallo— es una sola pieza (`LotteryRuns`), y el registro de auditoría, el acta y su huella son una sola implementación para ambos (§@sec-auditoria).
:::

## Autorización y alcance de proyecto {#sec-autorizacion}

[Sección reescrita (noviembre de 2026): pertenencias por proyecto, el proyecto en la dirección, las habilidades personales, los límites y el registro abierto]{.rev #rev-n-autorizacion}

MTAV atiende a muchas cooperativas desde una misma instalación, de modo que dos garantías son críticas: que cada usuario solo pueda hacer lo que su rol permite, y que los datos de una cooperativa nunca se filtren a otra. Ambas se aplican en **varias capas, de forma redundante y deliberada** (defensa en profundidad).

**Roles por pertenencia.** Una persona tiene una cuenta, y en cada proyecto una **pertenencia** (`Membership`) que dice si lo administra y a qué familia se sumó; la superadministración es un atributo de la cuenta, que no participa en ningún proyecto. Tres preguntas del modelo de usuario —si accede a un proyecto, si lo administra, qué familia tiene en él— responden toda cuestión de roles, y de ellas se derivan los demás roles.

**El proyecto en la barra de direcciones.** Todo lo que pertenece a un proyecto vive bajo `/projects/{proyecto}/…`, en lugar de un "proyecto actual" guardado en una cookie: los enlaces se comparten, cada pestaña es independiente. Un *middleware* (`ResolveProject`) deja entrar solo a quienes participan en el proyecto y a los superadministradores —a otros les responde que la página no existe— y hace de ese proyecto el valor por defecto de toda dirección construida durante la petición, en el servidor y en el navegador. Los modelos de un proyecto se resuelven a través de él (*scoped bindings*): cualquier identificador de otra cooperativa es ignorado ya en la capa de persistencia, de forma que el resto de la aplicación no distingue este identificador de uno que realmente no existe. Así el aislamiento se garantiza antes de llegar al controlador, protegiendo al sistema contra omisiones o descuidos.

**Autorización por políticas.** Cada acción sobre cada recurso se autoriza a través de una clase *Policy* de Laravel, siempre contra el proyecto del recurso. Las políticas de los recursos de un proyecto comparten una base —ver, crear, editar y eliminar— y cada una agrega sus reglas propias: en el foro, cualquiera abre temas y quien escribió un mensaje lo edita; en el chat, solo quien está en la conversación la lee. Sobre estas políticas hay un atajo: `Gate::before` concede acceso a todo a los superadministradores, salvo las **habilidades personales** —ordenar preferencias por una familia, responder a un evento, sumarse a una familia o pedirlo, y leer, escribir o administrar un chat—, que se evalúan para ellos como para cualquier otro usuario.

**Límites contra el abuso.** Como cualquiera puede registrarse y crear proyectos, todo aquello de lo que se podría abusar está acotado. Un proyecto nace limitado, con los topes que describe la Sección @sec-configuracion, y cada persona tiene a lo sumo dos proyectos limitados a la vez. Las invitaciones a una misma dirección, los pedidos de ingreso y las consultas al Asistente tienen tasas máximas. Una cuenta se confirma por correo, salvo que nazca de una invitación o del registro con Google (OAuth), cuyo correo ya está verificado. Una invitación es un enlace que vence a las dos semanas, y del que solo se guarda un *hash* de su clave. Una cuenta bloqueada por un superadministrador sale de todos sus proyectos en el acto, y su dirección de correo queda ocupada (es decir que no se puede volver a registrar).

**Los permisos en el *frontend*.** Cada recurso sobre el que el usuario puede actuar incluye, serializado hacia el *frontend* y para el usuario actual, qué acciones puede realizar sobre ese objeto (por ejemplo, si puede editarlo o eliminarlo). Así, la interfaz sabe qué mostrar o habilitar sin necesidad de consultas adicionales, y la decisión de permisos vive en un solo lugar —las políticas del *backend*—. Esto es una conveniencia para minimizar la lógica del *frontend*, no una medida de seguridad: el *backend* siempre determina y controla lo que el usuario puede o no hacer.

## Manejo de modelos y recursos {#sec-recursos}

[Sección reescrita (noviembre de 2026)]{.rev #rev-n-recursos}

Un punto de fricción habitual en las aplicaciones *full-stack* es cómo viajan los datos del *backend* al *frontend*: hay que decidir, para cada modelo, qué campos exponer y con qué forma, y en la dirección opuesta cómo se arman y validan los formularios. MTAV resuelve ambas cosas de la manera más simple de leer y de mantener por quien retome el proyecto: a mano, con una convención fija.

**Recursos.** Lo que una página recibe del servidor pasa por una clase de **recurso** (`app/Http/Resources`: persona, familia, unidad, tipo de vivienda, evento, archivo, invitación, ejecución del sorteo, proyecto, plano, conversación, mensaje…), que decide qué se expone de cada modelo. La convención es que una relación se incluye solo si ya fue cargada y un conteo solo si ya fue contado, de modo que serializar no dispare consultas; los recursos de las entidades de un proyecto la siguen, mientras que los del plano y del chat cuentan con que el controlador cargó sus relaciones. Los datos sensibles se condicionan a quien pide, y los recursos que admiten acciones embeben los permisos del usuario en la clave `can` (§@sec-autorizacion). Los modelos que una página muestra anuncian sus cambios al canal del proyecto, y la página vuelve a pedir el recurso que cambió (§@sec-arquitectura). El detalle está en el Apéndice A.

**Formularios.** Cada formulario está escrito para su entidad sobre los campos de Mantine, unidos al estado del formulario de Inertia por tres funciones pequeñas (`field`, `dateTime`, `checkbox`: el nombre del campo, su valor, cómo cambia y el error del servidor para él). La validación vive en un *form request* por entidad en el *backend*, que es la única fuente de verdad: todo error se lee igual, en el idioma de la aplicación, y el que no corresponde a ningún campo se muestra al pie del formulario. Las fechas se eligen en un calendario en el idioma de la persona, igual en todos los navegadores.

## Variantes y módulos {#sec-variantes}

[Sección nueva (noviembre de 2026)]{.rev #rev-n-variantes}

El núcleo de la plataforma —personas que expresan preferencias y un sorteo que reparte entre ellas los ítems de un conjunto— sirve a más que una cooperativa de vivienda. Para no construir una aplicación distinta por cada uso, MTAV se diseñó para entregarse en **variantes**: una misma base de código y una misma imagen, de la que cada despliegue (*deployment*) elige qué partes ofrece. La variante completa es MTAV, y es la que rige cuando no se nombra otra. Las demás variantes se obtienen quitando partes de MTAV; ninguna agrega funciones que MTAV no tenga.

Una variante es un archivo YAML que pertenece al despliegue, no al código. El repositorio incluye un ejemplo documentado, `variant.example.yaml`, con los valores de MTAV, y cada despliegue que difiere de MTAV tiene la suya en el repositorio, con el nombre de su entorno; viaja en la imagen de la versión, de modo que nada se escribe en el servidor. El archivo dice qué **módulos** existen en ese despliegue —cuentas, proyectos, consola, guía, sorteo abierto—, con qué **funciones** nace un proyecto y cuáles pueden cambiar sus administradores, cuál es su portada y qué dice su página de privacidad; lo que no dice conserva el valor de MTAV, y un archivo vacío, o ninguno, es MTAV. La aplicación lo lee al arrancar y se niega a arrancar si nombra un módulo, una función o una clave que no existe, diciendo cuál y dónde. Así, componer una variante nueva —por ejemplo, un despliegue con foro y galería pero sin chat ni eventos— es escribir un archivo, no código: las piezas las define el código una sola vez y la combinación, cada despliegue. Cada ruta de la aplicación declara a qué módulo pertenece, y una prueba recorre todas y rechaza la que no lo diga; solo quedan fuera de la regla las diez rutas que toda variante tiene (la portada, la página de privacidad, el cambio de idioma, el manifiesto de la aplicación, los archivos, la autenticación de los canales en tiempo real, las comprobaciones de salud y la respuesta a una dirección desconocida). Donde la variante no tiene el módulo, la ruta responde que no existe, en lugar de ocultarse, y no figura entre las que se envían al navegador. Si un proyecto tiene una función se decide en un único lugar, a partir de lo que la variante permite y de lo que el proyecto eligió, y todas las partes de la aplicación —las rutas, la navegación, la portada del proyecto, su configuración— consultan esa decisión.

La primera variante distinta es **Open Lottery**, el extremo opuesto: no tiene el módulo de cuentas y nadie inicia sesión. Una persona crea un sorteo, da nombre a lo que se reparte ("habitaciones", "turnos") y obtiene un enlace para compartir. Quienes abren el enlace se suman con su nombre y ordenan los ítems; todos ven quién está y quién ya ordenó, nunca qué ordenó; y quien organiza ejecuta el sorteo. Después, cualquiera con el enlace lee el acta, con cada ranking, lo que recibió cada uno y su huella. La identidad de cada persona es un secreto guardado en su navegador, del que el servidor solo almacena un *hash*. Un sorteo se ejecuta una sola vez (si la ejecución falla, puede repetirse), y un sorteo sin actividad durante noventa días se elimina. Es una prueba de concepto, pensada para obligar a que nada en MTAV quede acoplado de un modo que impida quitarlo, y usa el mismo motor, el mismo ciclo de ejecución y el mismo registro de auditoría que el sorteo de un proyecto (§@sec-capa-sorteo).

## El Asistente {#sec-asistente}

[Sección nueva (noviembre de 2026)]{.rev #rev-n-asistente}

El Asistente (§@sec-foro-chat) es la única pieza de la plataforma que depende de un servicio externo —un modelo de lenguaje de Anthropic—, y su arquitectura está pensada para que esa dependencia sea pequeña, barata y, sobre todo, incapaz de filtrar información.

**Qué sabe y qué no.** El Asistente recibe palabras y devuelve palabras: no tiene herramientas, ni acceso a internet, ni a la base de datos. Lo que sabe lo escribe el servidor en cada consulta: sus reglas, la guía del rol y el idioma de la persona, y unos pocos datos sobre ella y su proyecto —su nombre de pila, su rol, el nombre de su familia, el nombre del proyecto y qué funciones tiene, en qué estado está el sorteo y para cuándo, qué pasos de la puesta en marcha faltan, si el proyecto tiene administradores (nunca quiénes), cuántas consultas le quedan en el día, la fecha, y la lista de lugares de la aplicación a los que puede llevarla—. En la consulta no entra información sobre ninguna otra persona, de modo que el modelo no tiene nada ajeno que pudiera filtrar.

**Qué puede responder.** Su respuesta llega en una forma fija y se verifica antes de mostrarla: un enlace solo puede nombrar uno de los **lugares** que el servidor enumera para esa persona —según su rol, su familia y las funciones del proyecto—, y la dirección la construye el servidor. Así, el Asistente orienta a las personas dentro de la aplicación, pero no puede inventar un destino ni conducir a uno vedado.

**Qué no necesita modelo.** Los saludos, los agradecimientos y las preguntas que el propio Asistente ofrece se responden con **respuestas preparadas** —escritas de antemano, o calculadas a partir del proyecto— sin consultar al modelo y sin consumir del cupo del día; funcionan aun sin modelo alguno. Solo lo que la persona escribe con sus palabras va al modelo; varios mensajes seguidos se responden de una vez, con un historial corto.

**Límites y degradación.** Los cupos son pequeños y configurables: mensajes por persona y por día (la mitad desde un proyecto limitado o fuera de todo proyecto), y por despliegue; rechazar una consulta no consume nada. Si el servicio falla varias veces seguidas —por cuota, por caída, por una clave inválida—, el Asistente deja de consultarlo durante quince minutos: pide que se lo intente más tarde, con la guía disponible, y sigue respondiendo lo que no necesita modelo. Sin credenciales, declara que no está disponible para lo que requiere el modelo, y nada sale del servidor.

**La conexión con el modelo es intercambiable.** El Asistente habla con el modelo a través de una interfaz (`Brain`) con dos implementaciones: el SDK oficial con una clave de API, y la línea de comandos de Claude con una cuenta iniciada, útil para que el autor pruebe en su máquina o en los entornos de desarrollo mientras solo él los usa; en producción esta última queda desactivada, porque las condiciones del servicio no permiten enrutar por una suscripción las consultas de otras personas.

Un comando (`assistant:try`) pasa un conjunto de preguntas reales por el *prompt* real y muestra las respuestas, para que un desarrollador pueda juzgarlas o analizar el comportamiento del agente.

## Pruebas y calidad {#sec-pruebas}

[Sección nueva (noviembre de 2026)]{.rev #rev-n-pruebas}

Toda regla que la aplicación mantiene tiene una prueba que la enuncia, y toda corrección llega con la prueba que la habría detectado. La suite está organizada en capas, cada una con una pregunta propia. Las pruebas de **casos de uso** ejercitan las reglas de negocio a través de HTTP y desde el punto de vista de quien actúa ("un administrador ejecuta el sorteo…"), construyendo en cada caso solo los datos que necesita. Las **unitarias** verifican los *solvers* del sorteo y GLPK sobre datos planos, con resultados exactos. Las de **arquitectura** convierten reglas sobre el código en pruebas ejecutables: cada idioma dice lo que dice el inglés, los modelos no conocen HTTP, cada ruta pertenece a un módulo. Las de **estrés** corren GLPK sobre instancias difíciles e incluyen la verificación de equivalencia entre la búsqueda binaria y la Fase 1 original (§@sec-bb-equivalencia). Las de **navegador** recorren la aplicación real, página por página y flujo por flujo, en teléfono y en escritorio, y pasan cada página por un verificador de accesibilidad. Y las del ***frontend*** prueban su lógica en aislamiento.

La calidad no depende de la disciplina del momento. En la máquina del desarrollador, *hooks* de Git corren las pruebas rápidas antes de cada *commit* y el análisis de calidad antes de cada *push*. En la integración continua, cada *push* corre el conjunto completo —estilo, análisis estático, todas las suites, la construcción de la imagen—, y ni *staging* ni producción reciben una versión que no lo haya pasado (§@sec-entrega). Las herramientas, las capas y sus criterios se detallan en el Apéndice E.

## Entrega continua y despliegue en la nube {#sec-entrega}

[Sección nueva (noviembre de 2026)]{.rev #rev-n-entrega}

La entrega —cómo se construye una versión, cómo se prueba y cómo llega a cada entorno— está diseñada para que nadie tenga que entrar a un servidor, y para que lo que corre en producción sea lo mismo que se probó.

**El *pipeline*.** Cada *push* al repositorio corre en GitHub Actions el conjunto completo: estilo, *lint*, tipos y análisis estático; las pruebas de PHP y del *frontend*; la suite de navegador, en tres partes en paralelo; y la construcción de la **imagen de la versión**. Cuando un *push* modifica el *solver*, corre además la suite de estrés, que prueba GLPK con instancias difíciles. Esa suite solo informa: si falla, el resultado aparece junto al *commit*, pero no impide el despliegue.

**Una imagen, todos los roles.** La imagen de la versión contiene la aplicación entera —el *frontend* compilado y el código PHP con sus dependencias— sobre FrankenPHP,[^frankenphp] un servidor que reúne Caddy y PHP en un solo proceso; se ejecuta sin privilegios, no contiene configuración de ningún entorno, y cumple cada rol —servidor web, servidor de WebSockets, trabajadores de cola— según el comando con que se lanza. Las piezas que la construyen están fijadas: las imágenes base por *digest*, las descargas por suma de verificación (*checksum*) y las acciones de terceros por *commit*; solo los paquetes del sistema se toman de los repositorios de la imagen base, y la herramienta de línea de comandos del Asistente se fija por versión. Las versiones de todas esas piezas cambian solo por *commit*. La imagen se publica en el registro de GitHub, y lo que un despliegue nombra es su **digest**, que identifica su contenido.

**Entornos y despliegue azul/verde.** Un entorno es una base de datos, un **conmutador** (nginx) y dos **ranuras** para una versión cada una: la nueva arranca en la ranura que no está en uso y, solo cuando informa que está sana, el conmutador le pasa el tráfico; nadie ve el sitio caído, y si la nueva no arranca, la anterior nunca dejó de servir. Antes de desplegar sobre una versión en servicio se vuelca la base de datos (se conservan los últimos veinte volcados), y las migraciones corren mientras la versión anterior sigue sirviendo, de modo que deben dejarla funcionando. Volver atrás es arrancar de nuevo la versión anterior —que el servidor recuerda por su *digest*—, esperar a que esté sana y devolverle el tráfico.

**Los servidores.** MTAV corre en AWS: los servidores, la zona DNS, las copias de seguridad y los permisos de las identidades de despliegue están descritos como código (OpenTofu) en el repositorio, y cada servidor se instala solo en su primer arranque. Nadie entra a un servidor por SSH, en ningún caso: el único paso que sabe dónde vive cada entorno le entrega un pedido a través de AWS Systems Manager, y lo recibe una **compuerta** instalada en el servidor que acepta desde afuera tres pedidos —desplegar, volver atrás e informar qué corre— y rechaza todo lo demás, incluida cualquier imagen nombrada por una etiqueta y no por su *digest*. La copia de seguridad nocturna la pide un temporizador del propio servidor a esa misma compuerta, que solo la acepta desde allí. Cada entorno de GitHub tiene una identidad de AWS propia, que solo puede hablar con la compuerta de su propio entorno; las identidades de producción y del sorteo abierto pueden, además, preguntarle al servidor de *staging* qué versión corre, porque despliegan la que allí se probó. Lo que corre como administrador en el servidor —la compuerta, los pasos del despliegue, los archivos de composición— pertenece al servidor y se instala desde la infraestructura, nunca viene en la imagen. Una versión desplegada, venga de la rama que venga, actúa solo dentro de sus contenedores.

**Quién decide qué corre.** Cada entorno sigue una rama. Cada *push* a `dev` despliega el entorno de desarrollo por sí solo, desde datos de demostración frescos y sin que las pruebas lo condicionen, porque es donde se prueban las ramas. El entorno de *staging*, en cambio, se despliega solo cuando el *pipeline* pasa, y conserva sus datos. Producción se despliega solo a mano, desde `main`, y por defecto con la versión que corre *staging*. De `staging` a `main` los *commits* suben solo por avance rápido —el *pipeline* lo comprueba—, de modo que producción corre el mismo *commit* —y la misma imagen— que *staging* corrió. La decisión descansa en algo que no puede falsificarse: producción acepta un *digest* solo cuando la **atestación** firmada por GitHub dice que el *pipeline* lo construyó, desde ese *commit*, en una de esas dos ramas. La consola de la plataforma tiene una página de despliegues, para los superadministradores autorizados, que lanza estos mismos flujos y muestra qué corre cada entorno.

**Copias de seguridad.** Hay tres copias, por tres medios: un volcado de la base antes de cada despliegue, en el servidor; cada noche, la base y los archivos de cada entorno a un *bucket* de S3 en el que los servidores pueden escribir pero nunca leer ni borrar, que conserva cada copia cinco semanas bajo un bloqueo que ningún servidor puede levantar; y cada día, una instantánea de los discos de cada servidor, de las que se guardan las últimas siete.

## Registros, datos y privacidad {#sec-registros}

[Sección nueva (noviembre de 2026)]{.rev #rev-n-registros}

Una plataforma abierta a cualquiera debe poder dar cuenta de lo que pasa en ella, y decirles a las personas qué guarda de ellas. Tres piezas lo resuelven, y una página pública de privacidad —en cada idioma— dice lo mismo a las personas afectadas: cuando cambia lo que la plataforma registra, cambia también lo que la página declara.

**El registro de actividad.** Cada cambio y cada ingreso se escribe en un registro para la superadministración: qué se creó, cambió o eliminó —proyectos, familias, tipos, unidades, pertenencias, invitaciones, eventos, archivos, temas del foro, ejecuciones del sorteo, cuentas—, por quién, en qué proyecto, desde dónde y con qué valores antes y después; y cada inicio de sesión, cierre, intento fallido y restablecimiento de contraseña. No se registra qué consulta o lee cada persona. Los datos personales se anotan por campo (que el teléfono cambió, no a cuál), las contraseñas y claves no se anotan nunca, y los nombres se guardan como eran, para que una entrada siga diciendo quién hizo algo después de que su cuenta no exista. Un fallo al escribir el registro no hace fallar la operación registrada. Los intentos fallidos de ingreso se borran a los noventa días; el resto permanece, con su dirección IP borrada a los noventa días.

**El registro de errores.** La aplicación guarda sus propios errores, sin un servicio externo: cada error una sola vez por causa, contando las veces que vuelve, con la dirección y la persona si la había, y sin secretos —ni parámetros de consulta, ni valores de una consulta fallida, ni argumentos de una traza—. Los superadministradores los ven en la consola y los marcan resueltos; la cuenta propietaria del despliegue recibe por correo el primero de cada error nuevo.

**Exportación y eliminación.** Los administradores descargan las personas, las familias y las unidades de su proyecto como planillas, y la traza completa de cada sorteo. Cualquier persona puede eliminar su propia cuenta desde su perfil: sale de todos sus proyectos, y lo que aportó —archivos, eventos, mensajes, actas— permanece sin su nombre. Un proyecto eliminado se archiva si tuvo historia —los superadministradores lo pueden restaurar o eliminar definitivamente— y se borra de inmediato si no.

## Principios y patrones de diseño {#sec-patrones}

[Sección nueva (noviembre de 2026)]{.rev #rev-n-patrones}

Las secciones anteriores describen piezas concretas de la aplicación. Esta sección las relee en términos de los principios de diseño que las atraviesan, con el lugar del código donde cada uno se ve aplicado.

**Responsabilidad única.** Cada clase hace una sola cosa. Un controlador recibe la petición, delega y responde; un *form request* valida, y hay uno por entidad; una *Policy* autoriza; un *Resource* decide qué se expone; un servicio concentra la lógica del dominio (`LotteryService`, `FamilyService`, `InvitationService`). Esa separación es la que mantiene delgados a los controladores de la Sección @sec-arquitectura y permite probar cada pieza por separado.

**Inversión de dependencias e inyección.** El código depende de interfaces, y el contenedor de Laravel entrega las implementaciones. Los controladores reciben sus servicios en el constructor; la interfaz `Brain` del Asistente se resuelve a `ApiBrain` o a `CliBrain` según la configuración, en `AppServiceProvider`; y `PushSender` se resuelve a su implementación sobre Web Push. Las pruebas sustituyen una implementación sin tocar el código que la usa.

**Estrategia.** Donde hay más de una forma de hacer lo mismo, hay una interfaz y varias implementaciones intercambiables, y elegir el algoritmo es elegir una clase por configuración: `SolverInterface` para el sorteo (§@sec-capa-sorteo) y `Brain` para la conexión con el modelo de lenguaje (§@sec-asistente).

**Puertos y adaptadores.** El motor del sorteo no conoce la aplicación: habla con quien lo aloja a través de la interfaz `LotteryHost`, que implementa el servicio del sorteo de un proyecto y el del sorteo abierto (§@sec-capa-sorteo). La regla de dependencia está escrita como una prueba de arquitectura: los *solvers* no conocen los modelos, y los modelos no conocen HTTP (§@sec-pruebas).

**Observador y eventos.** Las acciones del dominio anuncian lo que pasó (`ProjectChanged`, `MessageSent`, `NotificationSent`), y los efectos —difundir, avisar a los dispositivos— ocurren aparte, en trabajos en cola (§@sec-arquitectura). Un observador de modelo (`MembershipObserver`) archiva una familia cuando queda vacía. Agregar un efecto no modifica la acción que lo provoca.

**Abierto a la extensión, cerrado a la modificación.** Una variante nueva es un archivo de configuración; un *solver* nuevo es una clase más; un idioma nuevo son sus diccionarios, sus guías y una línea de configuración (§@sec-i18n). En ninguno de los casos se modifica el código existente.

**Composición sobre herencia.** Los comportamientos transversales son *traits* que cada modelo compone según los necesita: `Archivable` (archivo y restauración), `RecordsActivity` (registro de actividad), `BroadcastsProjectChanges` (actualizaciones en vivo), `HasAvatar`. En el modelo de usuario, la pertenencia por proyecto reemplaza a las subclases de cuenta (Apéndice A.3).

**Una sola fuente de verdad (DRY).** Los permisos se deciden una vez, en las políticas, y viajan al *frontend* ya decididos (§@sec-autorizacion); la validación vive solo en los *form requests* (§@sec-recursos); las rutas se exponen al *frontend* desde Laravel en lugar de duplicarse; y cada idioma es un diccionario que las pruebas exigen completo.

**Fallar de forma segura, y una sola vez.** Escribir el registro de actividad está envuelto en `rescue` y nunca hace fallar la acción que registra (§@sec-registros), y lo mismo vale para la difusión en tiempo real (§@sec-arquitectura). Lo que no debe ocurrir dos veces se protege con un bloqueo de fila (`holdingLottery`, sobre `lockForUpdate`): un ranking enviado mientras arranca una ejecución queda en el manifiesto o es rechazado, y dos invalidaciones simultáneas ocurren una sola vez (§@sec-auditoria).

**Las reglas como pruebas.** Lo que se decide sobre el código se escribe como una prueba que lo vigila: remover código de depuración (*debug*); cada ruta declara su módulo; cada idioma dice lo mismo que el original inglés; la imagen se construye de piezas fijadas (§@sec-pruebas). De ese modo, una convención no depende de que alguien la recuerde.
