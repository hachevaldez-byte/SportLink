import { z } from 'zod';
import { ORG_TYPE_LABELS } from './brand.js';

export const loginSchema = z.object({
  email: z.string().email('Correo electrónico inválido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
});

export const registerSchema = z.object({
  email: z.string().email('Correo electrónico inválido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  nombre: z.string().min(2, 'Nombre requerido').max(120),
  rol: z.enum(['organizador', 'equipo', 'jugador']),
  organizacionNombre: z.string().min(2).max(120).optional(),
  etiquetaTipo: z.enum(ORG_TYPE_LABELS).optional(),
  equipoNombre: z.string().min(2).max(120).optional(),
  ciudad: z.string().max(80).optional(),
});

export const createPlayerSchema = z.object({
  nombreCompleto: z.string().min(3, 'Nombre completo requerido').max(150),
  telefono: z.string().min(7, 'Teléfono de contacto requerido').max(25),
  fechaNacimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha YYYY-MM-DD'),
  sexo: z.enum(['M', 'F']),
  tipoSangre: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'DESCONOCIDO']),
  sinCurp: z.boolean().default(false),
  curp: z.string().optional().nullable(),
  paisOrigen: z.string().max(80).optional().nullable(),
  emailJugador: z.string().email().optional().nullable(),
  tutorNombre: z.string().max(150).optional().nullable(),
  tutorContacto: z.string().max(80).optional().nullable(),
  consentimientoPrivacidadAceptado: z.boolean().optional(),
  doc1Tipo: z.string().max(60).optional().nullable(),
  doc2Tipo: z.string().max(60).optional().nullable(),
  categoriaEquipoId: z.string().optional().nullable(),
});

export const createCategorySchema = z.object({
  nombre: z.string().min(2).max(120),
  rama: z.enum(['varonil', 'femenil', 'mixto']),
  reglaEdadTipo: z.enum(['libre', 'rango_anos', 'rango_fechas']),
  anoMin: z.number().int().min(1940).max(2030).optional().nullable(),
  anoMax: z.number().int().min(1940).max(2030).optional().nullable(),
  fechaNacimientoMin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  fechaNacimientoMax: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  formato: z
    .enum(['todos_contra_todos_1', 'todos_contra_todos_2', 'grupos', 'eliminacion_directa'])
    .optional(),
  tarifaArbitraje: z.number().min(0).optional().nullable(),
});

export const createVenueSchema = z.object({
  nombre: z.string().min(2).max(140),
  direccion: z.string().min(4).max(240),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  notasAcceso: z.string().max(400).optional().nullable(),
  espacios: z
    .array(
      z.object({
        nombre: z.string().min(1).max(80),
        tipoEtiqueta: z.string().max(40).optional().nullable(),
      })
    )
    .min(1),
});

export const createChargeSchema = z.object({
  concepto: z.string().min(2).max(180),
  tipo: z.string().min(2).max(40),
  montoTotal: z.number().positive('El monto debe ser mayor a 0'),
  fechaVencimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
});

export const createAbonoSchema = z.object({
  monto: z.number().positive('El monto debe ser mayor a 0'),
  metodo: z.enum(['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'OTRO']),
  referencia: z.string().max(120).optional().nullable(),
  notas: z.string().max(300).optional().nullable(),
  fecha: z.string().optional(),
});

export const contactDemoSchema = z.object({
  nombre: z.string().min(2).max(120),
  organizacion: z.string().min(2).max(140),
  correo: z.string().email(),
  telefono: z.string().min(7).max(30),
  deportePrincipal: z.string().min(2).max(80),
  mensaje: z.string().min(5).max(1000),
  fechaDeseada: z.string().max(30).optional().nullable(),
});
