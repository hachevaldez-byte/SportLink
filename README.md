# RosterSport — Plataforma Multi-Deporte de Registro, Gestión de Torneos, Control de Jugadores y Cobros

Monorepo TypeScript end-to-end para gestionar torneos locales de **Béisbol/Sóftbol, Fútbol Soccer, Vóleibol y Flag Football** en **Web (100% de funciones)** y **App Móvil Android & iOS (Expo Development Build)**.

---

## Estructura del Monorepo

```text
SportLink/
├── package.json                  # npm workspaces + scripts globales
├── tsconfig.base.json            # Configuración TypeScript compartida
├── .gitignore                    # Excluye .env, storage_privado, builds y certificados
├── packages/
│   └── shared/                   # @rostersport/shared: marca, catálogo 4 deportes / 28 modalidades,
│                                 # etiquetas adaptativas, folios, CURP/EXT-, elegibilidad, abonos,
│                                 # generador de rol semanal, Elo + bono plantilla, ratings y Zod
└── apps/
    ├── api/                      # Fastify + Prisma ORM + PostgreSQL 19 + Argon2id + JWT + WS + Swagger
    │   ├── prisma/               # schema.prisma, migración inicial SQL y seed interactivo
    │   ├── scripts/              # bootstrap.sql (BD torneos_deportivos) y setup-env.ps1
    │   ├── src/                  # routes, services (PDF CR80, Excel/CSV, Mercado Pago, Push, Ratings)
    │   └── tests/                # Pruebas de integración contra PostgreSQL 19
    ├── web/                      # React + Vite + Tailwind (Paleta 60/30/10) + Leaflet/OSM
    │   └── src/                  # Landing pública, buscador por folio y 5 paneles por rol
    └── mobile/                   # React Native + Expo Development Build (Android & iOS)
        ├── app.json              # Permisos cámara, galería y notificaciones
        ├── eas.json              # Perfiles development / preview / production (NO Expo Go)
        └── src/                  # SQLite offline + cola idempotente, escáner QR, Push y pantallas por rol
```

---

## Requisitos del Entorno Windows Local

- **Node.js** >= 22 (probado en Node `v26.15.1` con soporte nativo `crypto.argon2Sync` para **Argon2id**).
- **PostgreSQL 19** corriendo en `localhost:5432` con usuario `"Hache"`.
- **Nota sobre PowerShell ExecutionPolicy en Windows:** Si PowerShell bloquea `npm.ps1`, utiliza `npm.cmd` y `npx.cmd` en todos los comandos (o habilita una sola vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`).

---

## Instalación y Configuración Inicial (Windows / PowerShell)

### 1. Instalar dependencias del monorepo
```powershell
npm.cmd install --legacy-peer-deps
npm.cmd rebuild esbuild @prisma/engines prisma @prisma/client
npm.cmd run build:shared
```

### 2. Crear base de datos independiente `torneos_deportivos` en PostgreSQL 19
*(No toca ni mezcla con `examenes_escolares`. Pedirá la contraseña de `"Hache"` de forma interactiva.)*
```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h localhost -p 5432 -U Hache -d postgres -f .\apps\api\scripts\bootstrap.sql
```

### 3. Generar `apps/api/.env` de forma segura (sin guardar contraseñas en el repo)
```powershell
powershell -ExecutionPolicy Bypass -File .\apps\api\scripts\setup-env.ps1
```

### 4. Aplicar migraciones Prisma y ejecutar Seed inicial
*(Pre-carga los 4 deportes con sus 28 modalidades, planes `$699`/`$6,490` MXN, flag `MERCADOPAGO_ENABLED=false` y solicita de forma interactiva/oculta la contraseña del `super_admin`.)*
```powershell
npm.cmd run db:generate
npm.cmd run db:deploy
npm.cmd run db:seed
```

---

## Ejecución en Desarrollo (Windows / PowerShell)

Abre terminales separadas en la raíz del proyecto:

```powershell
# Terminal 1 — Backend API (http://localhost:4001 | Swagger en http://localhost:4001/docs)
npm.cmd run dev:api

# Terminal 2 — Frontend Web (http://localhost:5173)
npm.cmd run dev:web
```

---

## App Móvil Android & iOS (Expo Development Build — NO Expo Go)

La app móvil utiliza módulos nativos (`expo-camera`, `expo-sqlite`, `expo-notifications`, `expo-image-picker`, `expo-secure-store`) que requieren **Development Build**:

```powershell
cd apps\mobile

# Opción A: Compilar Development Build con EAS (Android APK / iOS Simulator)
npx.cmd eas build --profile development --platform android
npx.cmd eas build --profile development --platform ios

# Opción B: Compilar nativamente en máquina local (requiere Android Studio / Xcode)
npx.cmd expo run:android
npx.cmd expo run:ios

# Iniciar Metro en modo Dev Client (apuntando a tu IP local en red Wi-Fi)
$env:EXPO_PUBLIC_API_URL = "http://TU_IP_LOCAL:4001"
npm.cmd run start
```

---

## Pruebas Automatizadas y Compilación

```powershell
# Pruebas unitarias (@rostersport/shared: Elo, ratings, rol semanal, CURP/EXT-, abonos, elegibilidad)
npm.cmd run test:unit

# Pruebas de integración contra PostgreSQL 19 (torneos_deportivos)
npm.cmd run test:integration

# Compilación y verificación de tipos de todo el monorepo
npm.cmd run build
npm.cmd run typecheck
```

---

## Guía Rápida de Pruebas Manuales (QA)

1. **Landing y Diseño 60/30/10 (`http://localhost:5173`):** Verifica paleta `#F0EDDA` / `#17211E` / `#15D49D` (con texto `#17211E` sobre menta), tabla comparativa Mensual (`$699`) vs. Anual (`$6,490`), 3 pilares, tarjetas de los 4 deportes y formulario de demo.
2. **Organizador (`/organizador`):** Registra una organización (etiqueta configurable: *Liga/Circuito/Torneo/Comité/Promotora*), crea una sede marcando coordenadas en el mapa gratuito OpenStreetMap/Leaflet, crea un torneo activando/desactivando switches de estadísticas y agrega categorías.
3. **Equipo / Club (`/equipo`):** Registra jugadores en el banco general (prueba CURP oficial, menor de 18 años con tutor y jugador extranjero sin CURP generando código `EXT-`). Crea una categoría *sin liga* (verifica que **Cobros a Jugadores** permanece oculto y bloqueado en API) y una categoría *inscrita en torneo* (usa la sugerencia automática de jugadores elegibles, registra cargos con abonos parciales, exporta Excel/CSV/PDF y descarga credenciales PDF CR80).
4. **Blindaje CURP y Bloqueos:** Desde un segundo equipo, busca la CURP de un jugador activo en el Equipo A (solo verás folio, iniciales y estatus). Verifica que incluso autorizando 2º equipo, no puede inscribirse en la **misma llave (mismo torneo + misma categoría)**, que dar de baja en Equipo A **no** promueve automáticamente a Equipo B como origen, y que bloquear por **adeudo** falla si no hay saldo pendiente registrado en la plataforma.
5. **Rol Semanal y Arbitraje Automático:** En `/organizador`, marca los equipos disponibles, genera sugerencia semanal (atrasados primero + doble jornada) y publica el rol: se generarán automáticamente cargos de arbitraje idempotentes y notificaciones. Corrige un acta oficial para verificar auditoría y recálculo de standings/ratings.
6. **Privacidad Pública (`/buscar` y `/torneos/:folio`):** Busca el folio de un jugador (`JUG-000001`) sin iniciar sesión y confirma que jamás aparecen CURP, teléfono, sangre, fecha de nacimiento ni documentos.
