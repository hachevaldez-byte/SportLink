-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('super_admin', 'organizador', 'arbitro', 'equipo', 'jugador');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PRUEBA', 'ACTIVA', 'GRACIA', 'SOLO_LECTURA', 'SUSPENDIDA');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('MANUAL', 'MERCADOPAGO', 'EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'OTRO');

-- CreateEnum
CREATE TYPE "PaymentApprovalStatus" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('BORRADOR', 'ACTIVO', 'FINALIZADO');

-- CreateEnum
CREATE TYPE "Rama" AS ENUM ('varonil', 'femenil', 'mixto');

-- CreateEnum
CREATE TYPE "AgeRuleType" AS ENUM ('libre', 'rango_anos', 'rango_fechas');

-- CreateEnum
CREATE TYPE "TournamentFormat" AS ENUM ('todos_contra_todos_1', 'todos_contra_todos_2', 'grupos', 'eliminacion_directa');

-- CreateEnum
CREATE TYPE "Sexo" AS ENUM ('M', 'F');

-- CreateEnum
CREATE TYPE "IdentifierType" AS ENUM ('CURP', 'EXTRANJERO_SIN_CURP', 'MENOR_SIN_CURP');

-- CreateEnum
CREATE TYPE "PlayerTeamLinkType" AS ENUM ('ORIGEN', 'SEGUNDO_EQUIPO');

-- CreateEnum
CREATE TYPE "PlayerTeamLinkStatus" AS ENUM ('PENDIENTE_JUGADOR', 'PENDIENTE_AUTORIZACION_ORIGEN', 'ACTIVO', 'BAJA');

-- CreateEnum
CREATE TYPE "DocumentReviewStatus" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "BlockReasonType" AS ENUM ('ADEUDO', 'MAL_COMPORTAMIENTO');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('ABIERTA', 'EN_REVISION', 'RESUELTA_LEVANTADO', 'RESUELTA_MANTENIDO');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('PENDIENTE', 'PROGRAMADO', 'EN_VIVO', 'JUGADO', 'REPROGRAMADO', 'DEFAULT');

-- CreateEnum
CREATE TYPE "SanctionType" AS ENUM ('AMARILLA', 'ROJA', 'SUSPENSION', 'CONDUCTA');

-- CreateEnum
CREATE TYPE "ChargeStatus" AS ENUM ('PENDIENTE', 'PARCIAL', 'LIQUIDADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "OrgChargeType" AS ENUM ('inscripcion', 'arbitraje', 'otro');

-- CreateEnum
CREATE TYPE "PlayerChargeType" AS ENUM ('mensualidad', 'arbitraje', 'inscripcion', 'uniforme_otro');

-- CreateEnum
CREATE TYPE "PlayerRatingTier" AS ENUM ('EN_CALIBRACION', 'INICIAL', 'COMPETITIVO', 'AVANZADO', 'ELITE');

-- CreateTable
CREATE TABLE "FolioSequence" (
    "entity" TEXT NOT NULL,
    "lastValue" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FolioSequence_pkey" PRIMARY KEY ("entity")
);

-- CreateTable
CREATE TABLE "ConfiguracionPlataforma" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "appBrandName" TEXT NOT NULL DEFAULT 'RosterSport',
    "mercadopagoEnabled" BOOLEAN NOT NULL DEFAULT false,
    "defaultTrialDays" INTEGER NOT NULL DEFAULT 30,
    "defaultGraceDays" INTEGER NOT NULL DEFAULT 7,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfiguracionPlataforma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanSuscripcion" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "precioMxn" DECIMAL(12,2) NOT NULL,
    "periodoMeses" INTEGER NOT NULL,
    "diasPrueba" INTEGER NOT NULL DEFAULT 30,
    "diasGracia" INTEGER NOT NULL DEFAULT 7,
    "destacado" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanSuscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "UserRole" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushToken" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "plataforma" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notificacion" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "dataJson" JSONB,
    "leida" BOOLEAN NOT NULL DEFAULT false,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deporte" (
    "id" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "etiquetaEspacioDefault" TEXT NOT NULL,
    "etiquetaOficial" TEXT NOT NULL,
    "estadisticasCatalogJson" JSONB NOT NULL,
    "desempateDefaultJson" JSONB NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Deporte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModalidadDeporte" (
    "id" TEXT NOT NULL,
    "deporteId" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "jugadoresPorEquipo" INTEGER NOT NULL,
    "etiquetaEspacioOverride" TEXT,
    "reglasDefaultJson" JSONB,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ModalidadDeporte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organizacion" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "etiquetaTipo" TEXT NOT NULL DEFAULT 'Liga',
    "descripcion" TEXT,
    "logoPath" TEXT,
    "ownerUserId" TEXT NOT NULL,
    "planId" TEXT,
    "estadoSuscripcion" "SubscriptionStatus" NOT NULL DEFAULT 'PRUEBA',
    "fechaInicioPrueba" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaVencimiento" TIMESTAMP(3) NOT NULL,
    "diasGracia" INTEGER NOT NULL DEFAULT 7,
    "ratingsPublicos" BOOLEAN NOT NULL DEFAULT true,
    "bloquearEquiposConAdeudo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagoSuscripcion" (
    "id" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "montoMxn" DECIMAL(12,2) NOT NULL,
    "metodo" "PaymentMethod" NOT NULL,
    "referencia" TEXT,
    "externalId" TEXT,
    "estado" "PaymentApprovalStatus" NOT NULL DEFAULT 'PENDIENTE',
    "notas" TEXT,
    "registradoPorId" TEXT,
    "pagadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PagoSuscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sede" (
    "id" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "notasAcceso" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sede_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EspacioJuego" (
    "id" TEXT NOT NULL,
    "sedeId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipoEtiqueta" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "EspacioJuego_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Torneo" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "deporteId" TEXT NOT NULL,
    "modalidadId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "temporada" TEXT NOT NULL,
    "descripcion" TEXT,
    "estado" "TournamentStatus" NOT NULL DEFAULT 'ACTIVO',
    "fechaInicio" TIMESTAMP(3),
    "fechaFin" TIMESTAMP(3),
    "estadisticasConfigJson" JSONB NOT NULL,
    "desempateConfigJson" JSONB NOT NULL,
    "tarifaArbitrajeDefault" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "minPartidosCalibracion" INTEGER NOT NULL DEFAULT 3,
    "bonoPlantillaTope" DOUBLE PRECISION NOT NULL DEFAULT 120,
    "dificultadScore" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Torneo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoriaTorneo" (
    "id" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rama" "Rama" NOT NULL,
    "reglaEdadTipo" "AgeRuleType" NOT NULL DEFAULT 'libre',
    "anoMin" INTEGER,
    "anoMax" INTEGER,
    "fechaNacimientoMin" TIMESTAMP(3),
    "fechaNacimientoMax" TIMESTAMP(3),
    "formato" "TournamentFormat" NOT NULL DEFAULT 'todos_contra_todos_1',
    "tarifaArbitraje" DECIMAL(12,2),
    "nivelRating" DOUBLE PRECISION NOT NULL DEFAULT 1200,
    "competitividadIdx" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "factorDificultad" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CategoriaTorneo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArbitroTorneo" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArbitroTorneo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Equipo" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "nombreCorto" TEXT,
    "ciudad" TEXT,
    "logoPath" TEXT,
    "descripcion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Equipo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoriaEquipo" (
    "id" TEXT NOT NULL,
    "equipoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "deporteId" TEXT NOT NULL,
    "modalidadId" TEXT NOT NULL,
    "rama" "Rama" NOT NULL,
    "reglaEdadTipo" "AgeRuleType" NOT NULL DEFAULT 'libre',
    "anoMin" INTEGER,
    "anoMax" INTEGER,
    "fechaNacimientoMin" TIMESTAMP(3),
    "fechaNacimientoMax" TIMESTAMP(3),
    "torneoId" TEXT,
    "categoriaTorneoId" TEXT,
    "sinTorneo" BOOLEAN NOT NULL DEFAULT true,
    "bloqueadoPorOrganizacion" BOOLEAN NOT NULL DEFAULT false,
    "motivoBloqueoOrg" TEXT,
    "eloRating" DOUBLE PRECISION NOT NULL DEFAULT 1200,
    "ratingEfectivo" DOUBLE PRECISION NOT NULL DEFAULT 1200,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CategoriaEquipo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Jugador" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "usuarioId" TEXT,
    "nombreCompleto" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "fechaNacimiento" TIMESTAMP(3) NOT NULL,
    "sexo" "Sexo" NOT NULL,
    "tipoSangre" TEXT NOT NULL,
    "tipoIdentificador" "IdentifierType" NOT NULL DEFAULT 'CURP',
    "curpNormalizada" TEXT,
    "codigoSinteticoExt" TEXT,
    "paisOrigen" TEXT,
    "sinCurpValidada" BOOLEAN NOT NULL DEFAULT false,
    "alertaDuplicadoExt" BOOLEAN NOT NULL DEFAULT false,
    "fotoPath" TEXT,
    "doc1Path" TEXT,
    "doc2Path" TEXT,
    "doc1Tipo" TEXT,
    "doc2Tipo" TEXT,
    "esMenor" BOOLEAN NOT NULL DEFAULT false,
    "tutorNombre" TEXT,
    "tutorContacto" TEXT,
    "consentimientoVersion" TEXT,
    "consentimientoFecha" TIMESTAMP(3),
    "consentimientoIp" TEXT,
    "equipoOrigenId" TEXT,
    "origenAceptadoPorEquipo" BOOLEAN NOT NULL DEFAULT false,
    "origenAceptadoPorJugador" BOOLEAN NOT NULL DEFAULT false,
    "bloqueadoGlobal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Jugador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JugadorEquipoRelacion" (
    "id" TEXT NOT NULL,
    "jugadorId" TEXT NOT NULL,
    "equipoId" TEXT NOT NULL,
    "tipo" "PlayerTeamLinkType" NOT NULL DEFAULT 'ORIGEN',
    "estado" "PlayerTeamLinkStatus" NOT NULL DEFAULT 'ACTIVO',
    "autorizadoPorEquipoOrigenId" TEXT,
    "esOrigenAceptadoPorClub" BOOLEAN NOT NULL DEFAULT false,
    "esOrigenAceptadoPorJugador" BOOLEAN NOT NULL DEFAULT false,
    "fechaAlta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaBaja" TIMESTAMP(3),
    "motivoBaja" TEXT,
    "liberadoPorUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JugadorEquipoRelacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JugadorCategoriaEquipo" (
    "id" TEXT NOT NULL,
    "jugadorId" TEXT NOT NULL,
    "categoriaEquipoId" TEXT NOT NULL,
    "numeroCamiseta" TEXT,
    "posicion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "fechaAlta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaBaja" TIMESTAMP(3),

    CONSTRAINT "JugadorCategoriaEquipo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevisionDocumentalTorneo" (
    "id" TEXT NOT NULL,
    "jugadorId" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "estado" "DocumentReviewStatus" NOT NULL DEFAULT 'PENDIENTE',
    "motivoRechazo" TEXT,
    "revisadoPorId" TEXT,
    "revisadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RevisionDocumentalTorneo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloqueoJugador" (
    "id" TEXT NOT NULL,
    "jugadorId" TEXT NOT NULL,
    "equipoId" TEXT NOT NULL,
    "motivoTipo" "BlockReasonType" NOT NULL,
    "motivoDetalle" TEXT NOT NULL,
    "evidenciaNota" TEXT,
    "cargoJugadorId" TEXT,
    "saldoVinculado" DECIMAL(12,2),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoPorId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "levantadoPorId" TEXT,
    "motivoLevantamiento" TEXT,
    "evidenciaLevantamiento" TEXT,
    "levantadoEn" TIMESTAMP(3),

    CONSTRAINT "BloqueoJugador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DisputaBloqueo" (
    "id" TEXT NOT NULL,
    "bloqueoId" TEXT NOT NULL,
    "solicitanteUserId" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "evidencia" TEXT,
    "estado" "DisputeStatus" NOT NULL DEFAULT 'ABIERTA',
    "resolucionNota" TEXT,
    "resueltoPorId" TEXT,
    "resueltoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisputaBloqueo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Partido" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "categoriaTorneoId" TEXT NOT NULL,
    "jornadaNumero" INTEGER NOT NULL,
    "equipoLocalCatId" TEXT NOT NULL,
    "equipoVisitanteCatId" TEXT NOT NULL,
    "sedeId" TEXT,
    "espacioJuegoId" TEXT,
    "arbitroUserId" TEXT,
    "fechaHora" TIMESTAMP(3),
    "estado" "MatchStatus" NOT NULL DEFAULT 'PENDIENTE',
    "esDobleJornada" BOOLEAN NOT NULL DEFAULT false,
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "publicadoEn" TIMESTAMP(3),
    "marcadorLocal" INTEGER NOT NULL DEFAULT 0,
    "marcadorVisitante" INTEGER NOT NULL DEFAULT 0,
    "setsLocal" INTEGER NOT NULL DEFAULT 0,
    "setsVisitante" INTEGER NOT NULL DEFAULT 0,
    "detalleMarcadorJson" JSONB,
    "equipoDefaultCatId" TEXT,
    "actaFinalizadaEn" TIMESTAMP(3),
    "actaClientSyncId" TEXT,
    "observacionesActa" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Partido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstadisticaPartidoJugador" (
    "id" TEXT NOT NULL,
    "partidoId" TEXT NOT NULL,
    "jugadorId" TEXT NOT NULL,
    "categoriaEquipoId" TEXT NOT NULL,
    "statsJson" JSONB NOT NULL,
    "asistio" BOOLEAN NOT NULL DEFAULT true,
    "esMvp" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EstadisticaPartidoJugador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SancionJugador" (
    "id" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "partidoId" TEXT,
    "jugadorId" TEXT NOT NULL,
    "categoriaEquipoId" TEXT NOT NULL,
    "tipo" "SanctionType" NOT NULL,
    "partidosSuspension" INTEGER NOT NULL DEFAULT 0,
    "partidosCumplidos" INTEGER NOT NULL DEFAULT 0,
    "motivo" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creadoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SancionJugador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditoriaActa" (
    "id" TEXT NOT NULL,
    "partidoId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "antesJson" JSONB NOT NULL,
    "despuesJson" JSONB NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditoriaActa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RatingJugadorTorneo" (
    "id" TEXT NOT NULL,
    "jugadorId" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "categoriaTorneoId" TEXT NOT NULL,
    "partidosJugados" INTEGER NOT NULL DEFAULT 0,
    "rating0a100" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "nivel" "PlayerRatingTier" NOT NULL DEFAULT 'EN_CALIBRACION',
    "factorDificultad" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "desgloseJson" JSONB,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RatingJugadorTorneo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CargoOrganizacion" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "organizacionId" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "categoriaTorneoId" TEXT,
    "categoriaEquipoId" TEXT NOT NULL,
    "partidoId" TEXT,
    "tipo" "OrgChargeType" NOT NULL,
    "concepto" TEXT NOT NULL,
    "montoTotal" DECIMAL(12,2) NOT NULL,
    "totalAbonado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "saldoPendiente" DECIMAL(12,2) NOT NULL,
    "estado" "ChargeStatus" NOT NULL DEFAULT 'PENDIENTE',
    "fechaVencimiento" TIMESTAMP(3),
    "idempotencyKey" TEXT,
    "creadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CargoOrganizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AbonoCargoOrganizacion" (
    "id" TEXT NOT NULL,
    "cargoId" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "monto" DECIMAL(12,2) NOT NULL,
    "metodo" "PaymentMethod" NOT NULL,
    "referencia" TEXT,
    "notas" TEXT,
    "registradoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbonoCargoOrganizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CargoJugador" (
    "id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "equipoId" TEXT NOT NULL,
    "categoriaEquipoId" TEXT NOT NULL,
    "torneoId" TEXT NOT NULL,
    "jugadorId" TEXT NOT NULL,
    "tipo" "PlayerChargeType" NOT NULL,
    "concepto" TEXT NOT NULL,
    "montoTotal" DECIMAL(12,2) NOT NULL,
    "totalAbonado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "saldoPendiente" DECIMAL(12,2) NOT NULL,
    "estado" "ChargeStatus" NOT NULL DEFAULT 'PENDIENTE',
    "fechaVencimiento" TIMESTAMP(3),
    "creadoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CargoJugador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AbonoCargoJugador" (
    "id" TEXT NOT NULL,
    "cargoId" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "monto" DECIMAL(12,2) NOT NULL,
    "metodo" "PaymentMethod" NOT NULL,
    "referencia" TEXT,
    "notas" TEXT,
    "registradoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbonoCargoJugador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolicitudDemo" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "organizacion" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "deportePrincipal" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "fechaDeseada" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolicitudDemo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlanSuscripcion_codigo_key" ON "PlanSuscripcion"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_usuarioId_idx" ON "RefreshToken"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "PushToken_token_key" ON "PushToken"("token");

-- CreateIndex
CREATE INDEX "PushToken_usuarioId_idx" ON "PushToken"("usuarioId");

-- CreateIndex
CREATE INDEX "Notificacion_usuarioId_leida_creadoEn_idx" ON "Notificacion"("usuarioId", "leida", "creadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "Deporte_clave_key" ON "Deporte"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "ModalidadDeporte_clave_key" ON "ModalidadDeporte"("clave");

-- CreateIndex
CREATE INDEX "ModalidadDeporte_deporteId_idx" ON "ModalidadDeporte"("deporteId");

-- CreateIndex
CREATE UNIQUE INDEX "Organizacion_folio_key" ON "Organizacion"("folio");

-- CreateIndex
CREATE INDEX "Organizacion_ownerUserId_idx" ON "Organizacion"("ownerUserId");

-- CreateIndex
CREATE INDEX "Organizacion_estadoSuscripcion_idx" ON "Organizacion"("estadoSuscripcion");

-- CreateIndex
CREATE UNIQUE INDEX "PagoSuscripcion_externalId_key" ON "PagoSuscripcion"("externalId");

-- CreateIndex
CREATE INDEX "PagoSuscripcion_organizacionId_estado_idx" ON "PagoSuscripcion"("organizacionId", "estado");

-- CreateIndex
CREATE INDEX "Sede_organizacionId_idx" ON "Sede"("organizacionId");

-- CreateIndex
CREATE INDEX "EspacioJuego_sedeId_idx" ON "EspacioJuego"("sedeId");

-- CreateIndex
CREATE UNIQUE INDEX "Torneo_folio_key" ON "Torneo"("folio");

-- CreateIndex
CREATE INDEX "Torneo_organizacionId_estado_idx" ON "Torneo"("organizacionId", "estado");

-- CreateIndex
CREATE INDEX "Torneo_deporteId_modalidadId_idx" ON "Torneo"("deporteId", "modalidadId");

-- CreateIndex
CREATE INDEX "CategoriaTorneo_torneoId_idx" ON "CategoriaTorneo"("torneoId");

-- CreateIndex
CREATE INDEX "ArbitroTorneo_organizacionId_idx" ON "ArbitroTorneo"("organizacionId");

-- CreateIndex
CREATE UNIQUE INDEX "ArbitroTorneo_usuarioId_torneoId_key" ON "ArbitroTorneo"("usuarioId", "torneoId");

-- CreateIndex
CREATE UNIQUE INDEX "Equipo_folio_key" ON "Equipo"("folio");

-- CreateIndex
CREATE INDEX "Equipo_ownerUserId_idx" ON "Equipo"("ownerUserId");

-- CreateIndex
CREATE INDEX "CategoriaEquipo_equipoId_torneoId_idx" ON "CategoriaEquipo"("equipoId", "torneoId");

-- CreateIndex
CREATE INDEX "CategoriaEquipo_torneoId_categoriaTorneoId_idx" ON "CategoriaEquipo"("torneoId", "categoriaTorneoId");

-- CreateIndex
CREATE UNIQUE INDEX "Jugador_folio_key" ON "Jugador"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "Jugador_usuarioId_key" ON "Jugador"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Jugador_curpNormalizada_key" ON "Jugador"("curpNormalizada");

-- CreateIndex
CREATE UNIQUE INDEX "Jugador_codigoSinteticoExt_key" ON "Jugador"("codigoSinteticoExt");

-- CreateIndex
CREATE INDEX "Jugador_nombreCompleto_idx" ON "Jugador"("nombreCompleto");

-- CreateIndex
CREATE INDEX "Jugador_fechaNacimiento_sexo_idx" ON "Jugador"("fechaNacimiento", "sexo");

-- CreateIndex
CREATE INDEX "Jugador_equipoOrigenId_idx" ON "Jugador"("equipoOrigenId");

-- CreateIndex
CREATE INDEX "Jugador_bloqueadoGlobal_idx" ON "Jugador"("bloqueadoGlobal");

-- CreateIndex
CREATE INDEX "JugadorEquipoRelacion_jugadorId_estado_idx" ON "JugadorEquipoRelacion"("jugadorId", "estado");

-- CreateIndex
CREATE INDEX "JugadorEquipoRelacion_equipoId_estado_idx" ON "JugadorEquipoRelacion"("equipoId", "estado");

-- CreateIndex
CREATE INDEX "JugadorCategoriaEquipo_categoriaEquipoId_activo_idx" ON "JugadorCategoriaEquipo"("categoriaEquipoId", "activo");

-- CreateIndex
CREATE UNIQUE INDEX "JugadorCategoriaEquipo_jugadorId_categoriaEquipoId_key" ON "JugadorCategoriaEquipo"("jugadorId", "categoriaEquipoId");

-- CreateIndex
CREATE INDEX "RevisionDocumentalTorneo_torneoId_estado_idx" ON "RevisionDocumentalTorneo"("torneoId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "RevisionDocumentalTorneo_jugadorId_torneoId_key" ON "RevisionDocumentalTorneo"("jugadorId", "torneoId");

-- CreateIndex
CREATE INDEX "BloqueoJugador_jugadorId_activo_idx" ON "BloqueoJugador"("jugadorId", "activo");

-- CreateIndex
CREATE INDEX "BloqueoJugador_equipoId_activo_idx" ON "BloqueoJugador"("equipoId", "activo");

-- CreateIndex
CREATE INDEX "DisputaBloqueo_estado_idx" ON "DisputaBloqueo"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "Partido_folio_key" ON "Partido"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "Partido_actaClientSyncId_key" ON "Partido"("actaClientSyncId");

-- CreateIndex
CREATE INDEX "Partido_torneoId_categoriaTorneoId_jornadaNumero_idx" ON "Partido"("torneoId", "categoriaTorneoId", "jornadaNumero");

-- CreateIndex
CREATE INDEX "Partido_torneoId_estado_idx" ON "Partido"("torneoId", "estado");

-- CreateIndex
CREATE INDEX "Partido_arbitroUserId_estado_idx" ON "Partido"("arbitroUserId", "estado");

-- CreateIndex
CREATE INDEX "EstadisticaPartidoJugador_jugadorId_idx" ON "EstadisticaPartidoJugador"("jugadorId");

-- CreateIndex
CREATE UNIQUE INDEX "EstadisticaPartidoJugador_partidoId_jugadorId_key" ON "EstadisticaPartidoJugador"("partidoId", "jugadorId");

-- CreateIndex
CREATE INDEX "SancionJugador_torneoId_jugadorId_activa_idx" ON "SancionJugador"("torneoId", "jugadorId", "activa");

-- CreateIndex
CREATE INDEX "AuditoriaActa_partidoId_idx" ON "AuditoriaActa"("partidoId");

-- CreateIndex
CREATE INDEX "RatingJugadorTorneo_torneoId_categoriaTorneoId_idx" ON "RatingJugadorTorneo"("torneoId", "categoriaTorneoId");

-- CreateIndex
CREATE UNIQUE INDEX "RatingJugadorTorneo_jugadorId_torneoId_categoriaTorneoId_key" ON "RatingJugadorTorneo"("jugadorId", "torneoId", "categoriaTorneoId");

-- CreateIndex
CREATE UNIQUE INDEX "CargoOrganizacion_folio_key" ON "CargoOrganizacion"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "CargoOrganizacion_idempotencyKey_key" ON "CargoOrganizacion"("idempotencyKey");

-- CreateIndex
CREATE INDEX "CargoOrganizacion_organizacionId_estado_idx" ON "CargoOrganizacion"("organizacionId", "estado");

-- CreateIndex
CREATE INDEX "CargoOrganizacion_categoriaEquipoId_estado_idx" ON "CargoOrganizacion"("categoriaEquipoId", "estado");

-- CreateIndex
CREATE INDEX "AbonoCargoOrganizacion_cargoId_idx" ON "AbonoCargoOrganizacion"("cargoId");

-- CreateIndex
CREATE UNIQUE INDEX "CargoJugador_folio_key" ON "CargoJugador"("folio");

-- CreateIndex
CREATE INDEX "CargoJugador_equipoId_jugadorId_estado_idx" ON "CargoJugador"("equipoId", "jugadorId", "estado");

-- CreateIndex
CREATE INDEX "CargoJugador_categoriaEquipoId_estado_idx" ON "CargoJugador"("categoriaEquipoId", "estado");

-- CreateIndex
CREATE INDEX "AbonoCargoJugador_cargoId_idx" ON "AbonoCargoJugador"("cargoId");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushToken" ADD CONSTRAINT "PushToken_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacion" ADD CONSTRAINT "Notificacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModalidadDeporte" ADD CONSTRAINT "ModalidadDeporte_deporteId_fkey" FOREIGN KEY ("deporteId") REFERENCES "Deporte"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Organizacion" ADD CONSTRAINT "Organizacion_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Organizacion" ADD CONSTRAINT "Organizacion_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PlanSuscripcion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagoSuscripcion" ADD CONSTRAINT "PagoSuscripcion_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagoSuscripcion" ADD CONSTRAINT "PagoSuscripcion_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PlanSuscripcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sede" ADD CONSTRAINT "Sede_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EspacioJuego" ADD CONSTRAINT "EspacioJuego_sedeId_fkey" FOREIGN KEY ("sedeId") REFERENCES "Sede"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Torneo" ADD CONSTRAINT "Torneo_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Torneo" ADD CONSTRAINT "Torneo_deporteId_fkey" FOREIGN KEY ("deporteId") REFERENCES "Deporte"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Torneo" ADD CONSTRAINT "Torneo_modalidadId_fkey" FOREIGN KEY ("modalidadId") REFERENCES "ModalidadDeporte"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoriaTorneo" ADD CONSTRAINT "CategoriaTorneo_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArbitroTorneo" ADD CONSTRAINT "ArbitroTorneo_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArbitroTorneo" ADD CONSTRAINT "ArbitroTorneo_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArbitroTorneo" ADD CONSTRAINT "ArbitroTorneo_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipo" ADD CONSTRAINT "Equipo_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoriaEquipo" ADD CONSTRAINT "CategoriaEquipo_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "Equipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoriaEquipo" ADD CONSTRAINT "CategoriaEquipo_deporteId_fkey" FOREIGN KEY ("deporteId") REFERENCES "Deporte"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoriaEquipo" ADD CONSTRAINT "CategoriaEquipo_modalidadId_fkey" FOREIGN KEY ("modalidadId") REFERENCES "ModalidadDeporte"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoriaEquipo" ADD CONSTRAINT "CategoriaEquipo_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoriaEquipo" ADD CONSTRAINT "CategoriaEquipo_categoriaTorneoId_fkey" FOREIGN KEY ("categoriaTorneoId") REFERENCES "CategoriaTorneo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Jugador" ADD CONSTRAINT "Jugador_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Jugador" ADD CONSTRAINT "Jugador_equipoOrigenId_fkey" FOREIGN KEY ("equipoOrigenId") REFERENCES "Equipo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JugadorEquipoRelacion" ADD CONSTRAINT "JugadorEquipoRelacion_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JugadorEquipoRelacion" ADD CONSTRAINT "JugadorEquipoRelacion_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "Equipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JugadorCategoriaEquipo" ADD CONSTRAINT "JugadorCategoriaEquipo_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JugadorCategoriaEquipo" ADD CONSTRAINT "JugadorCategoriaEquipo_categoriaEquipoId_fkey" FOREIGN KEY ("categoriaEquipoId") REFERENCES "CategoriaEquipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionDocumentalTorneo" ADD CONSTRAINT "RevisionDocumentalTorneo_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionDocumentalTorneo" ADD CONSTRAINT "RevisionDocumentalTorneo_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloqueoJugador" ADD CONSTRAINT "BloqueoJugador_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloqueoJugador" ADD CONSTRAINT "BloqueoJugador_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "Equipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloqueoJugador" ADD CONSTRAINT "BloqueoJugador_cargoJugadorId_fkey" FOREIGN KEY ("cargoJugadorId") REFERENCES "CargoJugador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputaBloqueo" ADD CONSTRAINT "DisputaBloqueo_bloqueoId_fkey" FOREIGN KEY ("bloqueoId") REFERENCES "BloqueoJugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partido" ADD CONSTRAINT "Partido_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partido" ADD CONSTRAINT "Partido_categoriaTorneoId_fkey" FOREIGN KEY ("categoriaTorneoId") REFERENCES "CategoriaTorneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partido" ADD CONSTRAINT "Partido_equipoLocalCatId_fkey" FOREIGN KEY ("equipoLocalCatId") REFERENCES "CategoriaEquipo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partido" ADD CONSTRAINT "Partido_equipoVisitanteCatId_fkey" FOREIGN KEY ("equipoVisitanteCatId") REFERENCES "CategoriaEquipo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partido" ADD CONSTRAINT "Partido_sedeId_fkey" FOREIGN KEY ("sedeId") REFERENCES "Sede"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partido" ADD CONSTRAINT "Partido_espacioJuegoId_fkey" FOREIGN KEY ("espacioJuegoId") REFERENCES "EspacioJuego"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Partido" ADD CONSTRAINT "Partido_arbitroUserId_fkey" FOREIGN KEY ("arbitroUserId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstadisticaPartidoJugador" ADD CONSTRAINT "EstadisticaPartidoJugador_partidoId_fkey" FOREIGN KEY ("partidoId") REFERENCES "Partido"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstadisticaPartidoJugador" ADD CONSTRAINT "EstadisticaPartidoJugador_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstadisticaPartidoJugador" ADD CONSTRAINT "EstadisticaPartidoJugador_categoriaEquipoId_fkey" FOREIGN KEY ("categoriaEquipoId") REFERENCES "CategoriaEquipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SancionJugador" ADD CONSTRAINT "SancionJugador_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SancionJugador" ADD CONSTRAINT "SancionJugador_partidoId_fkey" FOREIGN KEY ("partidoId") REFERENCES "Partido"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SancionJugador" ADD CONSTRAINT "SancionJugador_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SancionJugador" ADD CONSTRAINT "SancionJugador_categoriaEquipoId_fkey" FOREIGN KEY ("categoriaEquipoId") REFERENCES "CategoriaEquipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditoriaActa" ADD CONSTRAINT "AuditoriaActa_partidoId_fkey" FOREIGN KEY ("partidoId") REFERENCES "Partido"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingJugadorTorneo" ADD CONSTRAINT "RatingJugadorTorneo_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingJugadorTorneo" ADD CONSTRAINT "RatingJugadorTorneo_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RatingJugadorTorneo" ADD CONSTRAINT "RatingJugadorTorneo_categoriaTorneoId_fkey" FOREIGN KEY ("categoriaTorneoId") REFERENCES "CategoriaTorneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoOrganizacion" ADD CONSTRAINT "CargoOrganizacion_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoOrganizacion" ADD CONSTRAINT "CargoOrganizacion_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoOrganizacion" ADD CONSTRAINT "CargoOrganizacion_categoriaTorneoId_fkey" FOREIGN KEY ("categoriaTorneoId") REFERENCES "CategoriaTorneo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoOrganizacion" ADD CONSTRAINT "CargoOrganizacion_categoriaEquipoId_fkey" FOREIGN KEY ("categoriaEquipoId") REFERENCES "CategoriaEquipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoOrganizacion" ADD CONSTRAINT "CargoOrganizacion_partidoId_fkey" FOREIGN KEY ("partidoId") REFERENCES "Partido"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbonoCargoOrganizacion" ADD CONSTRAINT "AbonoCargoOrganizacion_cargoId_fkey" FOREIGN KEY ("cargoId") REFERENCES "CargoOrganizacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoJugador" ADD CONSTRAINT "CargoJugador_equipoId_fkey" FOREIGN KEY ("equipoId") REFERENCES "Equipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoJugador" ADD CONSTRAINT "CargoJugador_categoriaEquipoId_fkey" FOREIGN KEY ("categoriaEquipoId") REFERENCES "CategoriaEquipo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoJugador" ADD CONSTRAINT "CargoJugador_torneoId_fkey" FOREIGN KEY ("torneoId") REFERENCES "Torneo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CargoJugador" ADD CONSTRAINT "CargoJugador_jugadorId_fkey" FOREIGN KEY ("jugadorId") REFERENCES "Jugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbonoCargoJugador" ADD CONSTRAINT "AbonoCargoJugador_cargoId_fkey" FOREIGN KEY ("cargoId") REFERENCES "CargoJugador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

