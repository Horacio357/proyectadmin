import {
  Employee,
  EmployeeDocument,
  FleetUnit,
  JobPosition,
  MechanicalIncident,
  MonthlyRoster,
  ShiftCode,
  SuggestionRequest,
} from '../types';
import { getDaysInMonth, MONTH_NAMES } from './constants';

export function buildDefaultDocumentsForEmployee(
  id: string,
  legajo: string,
  puesto: JobPosition
): EmployeeDocument[] {
  if (puesto === 'CHOFER') {
    // Casos demostrativos para visualizar alertas en el Dashboard del Chofer y en Gestión de Personal:
    // - emp-chof-1 (Carlos Benítez): LINTI próxima a vencer en 6 días (2026-12-03)
    // - emp-chof-4 (Gustavo Medina): Examen Psicofísico próximo a vencer en 11 días (2026-12-08)
    // - emp-chof-8 (Lucas Ceballos): LINTI vencida recientemente (2026-11-22)
    const lintiExpiry =
      id === 'emp-chof-1'
        ? '2026-12-03'
        : id === 'emp-chof-8'
        ? '2026-11-22'
        : '2027-06-15';
    const psicoExpiry =
      id === 'emp-chof-4'
        ? '2026-12-08'
        : id === 'emp-chof-2'
        ? '2026-12-10'
        : '2027-05-20';

    return [
      {
        id: `doc-linti-${id}`,
        tipo: 'LINTI_D2',
        titulo: 'Licencia Nacional Habilitante (LINTI / Cat. D2)',
        numeroDocumento: `LNH-${legajo}-TUC`,
        fechaVencimiento: lintiExpiry,
      },
      {
        id: `doc-psico-${id}`,
        tipo: 'PSICOFISICO',
        titulo: 'Aptitud Psicofísica CNRT / Transporte',
        numeroDocumento: `PSI-${legajo}-26`,
        fechaVencimiento: psicoExpiry,
      },
    ];
  }

  if (puesto === 'MECANICO') {
    // emp-mec-1 (Roberto Gómez): Certificación de Seguridad en Fosa próxima a vencer (2026-12-05)
    // emp-mec-3 (Jorge Suárez): Apto Médico vencido (2026-11-24)
    const certExpiry = id === 'emp-mec-1' ? '2026-12-05' : '2027-08-10';
    const psicoExpiry = id === 'emp-mec-3' ? '2026-11-24' : '2027-04-30';

    return [
      {
        id: `doc-taller-${id}`,
        tipo: 'CERT_TALLER',
        titulo: 'Habilitación Técnica Fosa & Sistemas Neumáticos',
        numeroDocumento: `HT-${legajo}-TUC`,
        fechaVencimiento: certExpiry,
      },
      {
        id: `doc-psico-${id}`,
        tipo: 'PSICOFISICO',
        titulo: 'Apto Médico Laboral & Seguridad Industrial',
        numeroDocumento: `ART-${legajo}-26`,
        fechaVencimiento: psicoExpiry,
      },
    ];
  }

  // INSPECTOR
  // emp-insp-2 (Héctor Luna): Credencial de Fiscalización próxima a vencer (2026-12-06)
  const credExpiry = id === 'emp-insp-2' ? '2026-12-06' : '2027-09-15';
  return [
    {
      id: `doc-insp-${id}`,
      tipo: 'CREDENCIAL_INSP',
      titulo: 'Credencial Provincial de Fiscalización de Tránsito',
      numeroDocumento: `FISC-${legajo}-TUC`,
      fechaVencimiento: credExpiry,
    },
    {
      id: `doc-psico-${id}`,
      tipo: 'PSICOFISICO',
      titulo: 'Certificado de Aptitud Psicofísica Operativa',
      numeroDocumento: `PSI-${legajo}-26`,
      fechaVencimiento: '2027-07-01',
    },
  ];
}

const RAW_INITIAL_EMPLOYEES: Employee[] = [
  // Super Admin
  {
    id: 'emp-admin-1',
    legajo: 'ADM-001',
    nombre: 'Dante',
    apellido: 'Alighieri',
    email: 'gerencia@transporte-tucuman.com.ar',
    role: 'SUPER_ADMIN',
    puesto: 'INSPECTOR',
    preferenciaTurno: 'M',
    activo: true,
    estadoPerfil: 'APROBADO',
    antiguedadAnios: 12,
  },
  // Choferes Aprobados (Línea Urbana e Interurbana Tucumán)
  {
    id: 'emp-chof-1',
    legajo: 'CH-101',
    nombre: 'Carlos',
    apellido: 'Benítez',
    email: 'carlos.benitez@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'M',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-455-1234',
    antiguedadAnios: 8,
  },
  {
    id: 'emp-chof-2',
    legajo: 'CH-102',
    nombre: 'Juan Pablo',
    apellido: 'Mansilla',
    email: 'juan.mansilla@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'M',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-498-5678',
    antiguedadAnios: 5,
  },
  {
    id: 'emp-chof-3',
    legajo: 'CH-103',
    nombre: 'Esteban',
    apellido: 'Palavecino',
    email: 'esteban.palavecino@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'T',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-512-3490',
    antiguedadAnios: 10,
  },
  {
    id: 'emp-chof-4',
    legajo: 'CH-104',
    nombre: 'Gustavo',
    apellido: 'Medina',
    email: 'gustavo.medina@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'T',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-678-9012',
    antiguedadAnios: 3,
  },
  {
    id: 'emp-chof-5',
    legajo: 'CH-105',
    nombre: 'Miguel Ángel',
    apellido: 'Roldán',
    email: 'miguel.roldan@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'N',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-432-1098',
    antiguedadAnios: 7,
  },
  {
    id: 'emp-chof-6',
    legajo: 'CH-106',
    nombre: 'Rodrigo',
    apellido: 'Albornoz',
    email: 'rodrigo.albornoz@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'ROTATIVO',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-544-7788',
    antiguedadAnios: 2,
  },
  {
    id: 'emp-chof-7',
    legajo: 'CH-107',
    nombre: 'Fernando',
    apellido: 'Chávez',
    email: 'fernando.chavez@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'M',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-411-9900',
    antiguedadAnios: 6,
  },
  {
    id: 'emp-chof-8',
    legajo: 'CH-108',
    nombre: 'Lucas',
    apellido: 'Ceballos',
    email: 'lucas.ceballos@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'T',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-422-3344',
    antiguedadAnios: 4,
  },
  {
    id: 'emp-chof-9',
    legajo: 'CH-109',
    nombre: 'Matías',
    apellido: 'Argañaraz',
    email: 'matias.arganaraz@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'N',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-588-2211',
    antiguedadAnios: 9,
  },
  {
    id: 'emp-chof-10',
    legajo: 'CH-110',
    nombre: 'Alejandro',
    apellido: 'Díaz',
    email: 'alejandro.diaz@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'ROTATIVO',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-466-5544',
    antiguedadAnios: 1,
  },

  // Mecánicos Aprobados (Taller Central de Mantenimiento)
  {
    id: 'emp-mec-1',
    legajo: 'MEC-201',
    nombre: 'Roberto',
    apellido: 'Gómez',
    email: 'roberto.gomez@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'MECANICO',
    preferenciaTurno: 'M',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-555-1122',
    antiguedadAnios: 15,
  },
  {
    id: 'emp-mec-2',
    legajo: 'MEC-202',
    nombre: 'Javier',
    apellido: 'Peralta',
    email: 'javier.peralta@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'MECANICO',
    preferenciaTurno: 'T',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-555-3344',
    antiguedadAnios: 7,
  },
  {
    id: 'emp-mec-3',
    legajo: 'MEC-203',
    nombre: 'Jorge',
    apellido: 'Suárez',
    email: 'jorge.suarez@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'MECANICO',
    preferenciaTurno: 'N',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-555-5566',
    antiguedadAnios: 4,
  },
  {
    id: 'emp-mec-4',
    legajo: 'MEC-204',
    nombre: 'Nicolás',
    apellido: 'Barrientos',
    email: 'nicolas.barrientos@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'MECANICO',
    preferenciaTurno: 'ROTATIVO',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-555-7788',
    antiguedadAnios: 3,
  },

  // Inspectores Aprobados (Control de Líneas y Boletos)
  {
    id: 'emp-insp-1',
    legajo: 'INS-301',
    nombre: 'Marcos',
    apellido: 'Díaz',
    email: 'marcos.diaz@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'INSPECTOR',
    preferenciaTurno: 'M',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-444-1212',
    antiguedadAnios: 11,
  },
  {
    id: 'emp-insp-2',
    legajo: 'INS-302',
    nombre: 'Héctor',
    apellido: 'Luna',
    email: 'hector.luna@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'INSPECTOR',
    preferenciaTurno: 'T',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-444-3434',
    antiguedadAnios: 8,
  },
  {
    id: 'emp-insp-3',
    legajo: 'INS-303',
    nombre: 'Cristian',
    apellido: 'Villalba',
    email: 'cristian.villalba@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'INSPECTOR',
    preferenciaTurno: 'ROTATIVO',
    activo: true,
    estadoPerfil: 'APROBADO',
    telefono: '381-444-5656',
    antiguedadAnios: 6,
  },

  // Perfiles PENDIENTES DE APROBACIÓN (para prueba del Super Administrador)
  {
    id: 'emp-pend-1',
    legajo: 'CH-115',
    nombre: 'Ramón',
    apellido: 'Valdez',
    email: 'ramon.valdez@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'CHOFER',
    preferenciaTurno: 'M',
    activo: false,
    estadoPerfil: 'PENDIENTE',
    telefono: '381-622-4411',
    antiguedadAnios: 0,
  },
  {
    id: 'emp-pend-2',
    legajo: 'MEC-205',
    nombre: 'Mauricio',
    apellido: 'Luna',
    email: 'mauricio.luna@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'MECANICO',
    preferenciaTurno: 'T',
    activo: false,
    estadoPerfil: 'PENDIENTE',
    telefono: '381-533-8822',
    antiguedadAnios: 0,
  },

  // Perfil DENEGADO (ejemplo histórico)
  {
    id: 'emp-den-1',
    legajo: 'INS-305',
    nombre: 'Esteban',
    apellido: 'Juárez',
    email: 'esteban.juarez@transporte-tucuman.com.ar',
    role: 'OPERATIVO',
    puesto: 'INSPECTOR',
    preferenciaTurno: 'N',
    activo: false,
    estadoPerfil: 'DENEGADO',
    motivoRechazo: 'Licencia Nacional Habilitante vencida y falta de homologación médica.',
    telefono: '381-400-9911',
    antiguedadAnios: 0,
  },
];

export const INITIAL_EMPLOYEES: Employee[] = RAW_INITIAL_EMPLOYEES.map((emp) => ({
  ...emp,
  documentacion: emp.documentacion || buildDefaultDocumentsForEmployee(emp.id, emp.legajo, emp.puesto),
}));

// Generador de asignaciones iniciales realistas para cualquier mes y año
export function generateInitialAssignments(year: number = 2026, month: number = 11): MonthlyRoster {
  const daysInMonth = getDaysInMonth(year, month);
  const monthLabel = MONTH_NAMES[month - 1] || 'Mes';
  const asignaciones: Record<string, Record<number, ShiftCode>> = {};

  // Solo generar turnos para empleados que estén APROBADOS
  INITIAL_EMPLOYEES.filter((e) => e.role === 'OPERATIVO' && e.estadoPerfil === 'APROBADO').forEach(
    (emp, index) => {
      asignaciones[emp.id] = {};
      const cycleOffset = index % 7;

      for (let day = 1; day <= daysInMonth; day++) {
        const isRestDay = (day + cycleOffset) % 5 === 0;

        if (isRestDay) {
          asignaciones[emp.id][day] = 'F';
        } else {
          if (emp.preferenciaTurno === 'M') {
            asignaciones[emp.id][day] = 'M';
          } else if (emp.preferenciaTurno === 'T') {
            asignaciones[emp.id][day] = 'T';
          } else if (emp.preferenciaTurno === 'N') {
            asignaciones[emp.id][day] = 'N';
          } else {
            const week = Math.floor((day - 1) / 7);
            const rotShifts: ShiftCode[] = ['M', 'T', 'N'];
            asignaciones[emp.id][day] = rotShifts[(week + index) % 3];
          }
        }
      }
    }
  );

  // Infracciones intencionales para demostración del semáforo legal:
  // 1) Chofer Carlos Benítez: 8 días seguidos trabajados (días 10 al 17 sin franco)
  if (asignaciones['emp-chof-1'] && daysInMonth >= 17) {
    for (let d = 10; d <= 17; d++) {
      asignaciones['emp-chof-1'][d] = 'M';
    }
  }

  // 2) Chofer Juan Pablo Mansilla: turno Tarde el día 5 y turno Mañana el día 6 (< 12h descanso)
  if (asignaciones['emp-chof-2'] && daysInMonth >= 6) {
    asignaciones['emp-chof-2'][5] = 'T';
    asignaciones['emp-chof-2'][6] = 'M';
  }

  return {
    id: `roster-${year}-${month}`,
    anio: year,
    mes: month,
    nombre: `Diagrama Mensual - ${monthLabel} ${year}`,
    estado: 'BORRADOR',
    asignaciones,
    updatedAt: new Date().toISOString(),
  };
}

export const INITIAL_SUGGESTIONS: SuggestionRequest[] = [
  {
    id: 'sug-1',
    usuarioId: 'emp-chof-1',
    usuarioNombre: 'Carlos Benítez',
    puesto: 'CHOFER',
    dia: 14,
    mes: 11,
    anio: 2026,
    tipo: 'PEDIDO_FRANCO',
    turnoActual: 'M',
    turnoDeseado: 'F',
    motivo:
      'Trámite urgente de renovación de Licencia Nacional Habilitante (LNH) en San Miguel de Tucumán.',
    estado: 'PENDIENTE',
    fechaCreacion: '2026-10-28T09:30:00Z',
  },
  {
    id: 'sug-2',
    usuarioId: 'emp-mec-1',
    usuarioNombre: 'Roberto Gómez',
    puesto: 'MECANICO',
    dia: 18,
    mes: 11,
    anio: 2026,
    tipo: 'CAMBIO_TURNO',
    turnoActual: 'T',
    turnoDeseado: 'M',
    motivo: 'Permuta acordada con Javier Peralta para cubrir guardia de fosa por la mañana.',
    estado: 'PENDIENTE',
    fechaCreacion: '2026-10-29T14:15:00Z',
  },
];

// Unidades de Flota (Corredor Metropolitano Tafí Viejo - San Miguel de Tucumán)
export const INITIAL_FLEET_UNITS: FleetUnit[] = [
  {
    id: 'unit-101',
    interno: 'Interno #101',
    patente: 'AF 412 TK',
    linea: 'Línea 130 • Tafí Viejo x Diagonal',
    corredor: 'Cabecera Tafí Viejo ↔ Terminal Tucumán',
    estadoUnidad: 'EN_SERVICIO',
    choferTurnoMId: 'emp-chof-1', // Carlos Benítez
    choferTurnoTId: 'emp-chof-3', // Esteban Palavecino
    choferTurnoNId: 'emp-chof-5', // Miguel Ángel Roldán
    cabeceraRelevo: 'Terminal TUC',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.7485,
    lng: -65.2495,
    velocidadKmh: 46,
    duracionTeoricaMin: 52,
    duracionTransitoRealMin: 54,
    demoraMinutos: 2,
    nivelCongestion: 'FLUIDO',
    tramoActual: 'Ruta Prov. 314 • Altura Lomas de Tafí',
    ultimaActualizacion: '13:45',
  },
  {
    id: 'unit-102',
    interno: 'Interno #102',
    patente: 'AG 890 TV',
    linea: 'Línea 130 • Tafí Viejo x Diagonal',
    corredor: 'Cabecera Tafí Viejo ↔ Terminal Tucumán',
    estadoUnidad: 'CON_DEMORA',
    choferTurnoMId: 'emp-chof-2', // Juan Pablo Mansilla
    choferTurnoTId: 'emp-chof-4', // Gustavo Medina
    choferTurnoNId: 'emp-chof-9', // Matías Argañaraz
    cabeceraRelevo: 'Terminal TUC',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.8245,
    lng: -65.2185,
    velocidadKmh: 14,
    duracionTeoricaMin: 52,
    duracionTransitoRealMin: 68,
    demoraMinutos: 16,
    nivelCongestion: 'CONGESTION_CRITICA',
    tramoActual: 'Av. Mate de Luna y Av. Mitre (Congestión Centro)',
    ultimaActualizacion: '13:45',
  },
  {
    id: 'unit-103',
    interno: 'Interno #103',
    patente: 'AE 551 SM',
    linea: 'Línea 130 • Ramal Ruta 9 / Lomas',
    corredor: 'Lomas de Tafí ↔ Plaza Independencia / Terminal',
    estadoUnidad: 'EN_SERVICIO',
    choferTurnoMId: 'emp-chof-7', // Fernando Chávez
    choferTurnoTId: 'emp-chof-8', // Lucas Ceballos
    choferTurnoNId: 'emp-chof-6', // Rodrigo Albornoz
    cabeceraRelevo: 'Cabecera Tafí Viejo',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.7842,
    lng: -65.231,
    velocidadKmh: 34,
    duracionTeoricaMin: 48,
    duracionTransitoRealMin: 53,
    demoraMinutos: 5,
    nivelCongestion: 'MODERADO',
    tramoActual: 'Acceso Norte • Rotonda Constitución',
    ultimaActualizacion: '13:45',
  },
  {
    id: 'unit-104',
    interno: 'Interno #104',
    patente: 'AF 903 YB',
    linea: 'Línea 131 • Tafí Viejo x Camino del Perú',
    corredor: 'Cabecera Tafí Viejo ↔ Av. Belgrano ↔ Terminal',
    estadoUnidad: 'CON_DEMORA',
    choferTurnoMId: 'emp-chof-6', // Rodrigo Albornoz
    choferTurnoTId: 'emp-chof-10', // Alejandro Díaz
    choferTurnoNId: 'emp-chof-5', // Miguel Ángel Roldán
    cabeceraRelevo: 'Control Diagonal Ruta 314',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.8112,
    lng: -65.2422,
    velocidadKmh: 18,
    duracionTeoricaMin: 55,
    duracionTransitoRealMin: 67,
    demoraMinutos: 12,
    nivelCongestion: 'CONGESTION_CRITICA',
    tramoActual: 'Camino del Perú y Av. Belgrano (Semáforo lento)',
    ultimaActualizacion: '13:45',
  },
  {
    id: 'unit-105',
    interno: 'Interno #105',
    patente: 'AD 719 QN',
    linea: 'Línea 130 • Tafí Viejo x Diagonal',
    corredor: 'Cabecera Tafí Viejo ↔ Terminal Tucumán',
    estadoUnidad: 'EN_SERVICIO',
    choferTurnoMId: 'emp-chof-10', // Alejandro Díaz
    choferTurnoTId: 'emp-chof-3', // Esteban Palavecino
    choferTurnoNId: 'emp-chof-9', // Matías Argañaraz
    cabeceraRelevo: 'Terminal TUC',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.7314,
    lng: -65.2592,
    velocidadKmh: 48,
    duracionTeoricaMin: 52,
    duracionTransitoRealMin: 52,
    demoraMinutos: 0,
    nivelCongestion: 'FLUIDO',
    tramoActual: 'Cabecera Tafí Viejo (Saliente en horario)',
    ultimaActualizacion: '13:45',
  },
  {
    id: 'unit-106',
    interno: 'Interno #106',
    patente: 'AE 118 CX',
    linea: 'Línea 130 • Tafí Viejo x Diagonal',
    corredor: 'Cabecera Tafí Viejo ↔ Terminal Tucumán',
    estadoUnidad: 'EN_TALLER',
    choferTurnoMId: 'emp-chof-1',
    choferTurnoTId: 'emp-chof-4',
    choferTurnoNId: 'emp-chof-9',
    cabeceraRelevo: 'Cabecera Tafí Viejo',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.736,
    lng: -65.255,
    velocidadKmh: 0,
    duracionTeoricaMin: 52,
    duracionTransitoRealMin: 52,
    demoraMinutos: 0,
    nivelCongestion: 'FLUIDO',
    tramoActual: 'Taller Central Tafí Viejo (Fosa #2)',
    ultimaActualizacion: '13:45',
  },
  {
    id: 'unit-107',
    interno: 'Interno #107',
    patente: 'AG 304 LP',
    linea: 'Auxilio / Refuerzo Metropolitano',
    corredor: 'Disponible en Cabecera / Terminal para Relevos',
    estadoUnidad: 'RESERVA',
    cabeceraRelevo: 'Terminal TUC',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.8358,
    lng: -65.1955,
    velocidadKmh: 0,
    duracionTeoricaMin: 52,
    duracionTransitoRealMin: 52,
    demoraMinutos: 0,
    nivelCongestion: 'FLUIDO',
    tramoActual: 'Plataforma Reserva Terminal Tucumán (Listo para salir)',
    ultimaActualizacion: '13:45',
  },
  {
    id: 'unit-108',
    interno: 'Interno #108',
    patente: 'AG 510 RT',
    linea: 'Auxilio / Refuerzo Tafí Viejo',
    corredor: 'Disponible en Cabecera Tafí Viejo',
    estadoUnidad: 'RESERVA',
    cabeceraRelevo: 'Cabecera Tafí Viejo',
    horarioRelevoTeoricoM_T: '14:00',
    horarioRelevoTeoricoT_N: '22:00',
    lat: -26.7322,
    lng: -65.258,
    velocidadKmh: 0,
    duracionTeoricaMin: 52,
    duracionTransitoRealMin: 52,
    demoraMinutos: 0,
    nivelCongestion: 'FLUIDO',
    tramoActual: 'Playón Cabecera Tafí Viejo (Listo para salir)',
    ultimaActualizacion: '13:45',
  },
];

export const INITIAL_MECHANICAL_INCIDENTS: MechanicalIncident[] = [
  {
    id: 'inc-101',
    unitId: 'unit-106',
    interno: 'Interno #106',
    patente: 'AE 118 CX',
    reportadoPorId: 'emp-chof-1',
    reportadoPorNombre: 'Carlos Benítez',
    mecanicoAsignadoId: 'emp-mec-1',
    mecanicoAsignadoNombre: 'Roberto Gómez',
    sistema: 'PUERTAS_ACCESO',
    prioridad: 'CRITICA_PARADA',
    descripcion:
      'Pérdida de presión en electroválvula neumática de puerta trasera y sensor de enclavamiento.',
    estado: 'EN_REPARACION',
    fechaReporte: '2026-11-27T09:20:00Z',
    notasMecanico: 'Reemplazando sello de cilindro neumático en Fosa #2.',
  },
  {
    id: 'inc-102',
    unitId: 'unit-102',
    interno: 'Interno #102',
    patente: 'AG 890 TV',
    reportadoPorId: 'emp-chof-2',
    reportadoPorNombre: 'Juan Pablo Mansilla',
    mecanicoAsignadoId: 'emp-mec-2',
    mecanicoAsignadoNombre: 'Javier Peralta',
    sistema: 'FRENOS_NEUMATICA',
    prioridad: 'ALTA_FIN_VUELTA',
    descripcion:
      'Vibración leve en pedal de freno al descender por Diagonal Lechesi. Revisar regulación al finalizar vuelta.',
    estado: 'ABIERTA',
    fechaReporte: '2026-11-27T11:45:00Z',
  },
];

