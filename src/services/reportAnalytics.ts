import {
  Employee,
  FleetUnit,
  MechanicalIncident,
  MechanicalSystemType,
  MonthlyRoster,
  RosterAuditSummary,
  SuggestionRequest,
} from '../types';
import { getDaysInMonth, MONTH_NAMES, POSITION_CONFIG } from '../data/constants';
import { auditEmployeeRoster, getEmployeeDocumentSummary } from './legalEngine';
import {
  compareHistoricalVsRealSchedules,
  detectSeasonalPeriodFromMonth,
  FleetSeasonalComparisonSummary,
} from './seasonalScheduleEngine';

export interface StaffReportRow {
  id: string;
  legajo: string;
  nombreCompleto: string;
  puestoLabel: string;
  totalHoras: number;
  francosAsignados: number;
  francosRequeridos: number;
  turnosM: number;
  turnosT: number;
  turnosN: number;
  licenciasOVac: number;
  estadoLegal: 'OK' | 'WARNING' | 'DANGER';
  lecturaConfirmada: boolean;
}

export interface FleetReportRow {
  id: string;
  interno: string;
  patente: string;
  estado: string;
  demoraMinutos: number;
  kmTrackMe?: number;
  adherenciaPct?: number;
  tramoActual: string;
}

export interface WorkshopSystemStat {
  sistema: MechanicalSystemType;
  label: string;
  total: number;
  abiertas: number;
  resueltas: number;
}

export interface UrgentDocumentReportRow {
  empleado: string;
  legajo: string;
  puesto: string;
  documento: string;
  vencimiento: string;
  estado: 'VENCIDO' | 'POR_VENCER';
  diasRestantes: number;
}

export interface ExecutiveReportAnalytics {
  year: number;
  month: number;
  monthLabel: string;
  daysInMonth: number;
  totalOperativos: number;
  totalHorasMes: number;
  promedioHorasPorPersona: number;
  lecturasConfirmadas: number;
  tasaLecturaPct: number;
  auditSummary: RosterAuditSummary;
  requestsStats: {
    total: number;
    pendientes: number;
    aprobadas: number;
    rechazadas: number;
  };
  fleetStats: {
    totalUnidades: number;
    enServicio: number;
    conDemora: number;
    enTaller: number;
    enReserva: number;
    demoraPromedioMin: number;
    adherenciaPromedioPct: number | null;
    totalKmTrackMe: number;
  };
  workshopStats: {
    totalOrdenes: number;
    abiertas: number;
    enReparacion: number;
    resueltas: number;
    criticas: number;
    bySystem: WorkshopSystemStat[];
  };
  staffRows: StaffReportRow[];
  fleetRows: FleetReportRow[];
  urgentDocs: UrgentDocumentReportRow[];
  seasonalComparison: FleetSeasonalComparisonSummary;
}

const SYSTEM_LABELS: Record<MechanicalSystemType, string> = {
  FRENOS_NEUMATICA: 'Frenos & Neumática',
  MOTOR_TEMPERATURA: 'Motor & Temperatura',
  PUERTAS_ACCESO: 'Puertas & Acceso',
  TREN_DELANTERO_NEUMATICOS: 'Tren Delantero',
  ELECTRICO_AIRE: 'Eléctrico & Aire',
};

export function buildExecutiveReportAnalytics(params: {
  employees: Employee[];
  roster: MonthlyRoster;
  auditSummary: RosterAuditSummary;
  fleetUnits: FleetUnit[];
  incidents: MechanicalIncident[];
  suggestions: SuggestionRequest[];
}): ExecutiveReportAnalytics {
  const { employees, roster, auditSummary, fleetUnits, incidents, suggestions } = params;
  const daysInMonth = getDaysInMonth(roster.anio, roster.mes);
  const activeOps = employees.filter(
    (e) =>
      e.activo &&
      e.role === 'OPERATIVO' &&
      (e.estadoPerfil === undefined || e.estadoPerfil === 'APROBADO')
  );

  let totalHorasMes = 0;
  let lecturasConfirmadas = 0;

  const staffRows: StaffReportRow[] = activeOps.map((emp) => {
    const assigns = roster.asignaciones[emp.id] || {};
    const comp = auditEmployeeRoster(emp, assigns, roster.anio, roster.mes);
    let turnosM = 0;
    let turnosT = 0;
    let turnosN = 0;
    let licenciasOVac = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const s = assigns[d] || 'F';
      if (s === 'M') turnosM++;
      else if (s === 'T') turnosT++;
      else if (s === 'N') turnosN++;
      else if (s === 'L' || s === 'V') licenciasOVac++;
    }

    const lecturaConfirmada = Boolean(roster.confirmacionesLectura?.[emp.id]);
    if (lecturaConfirmada) lecturasConfirmadas++;
    totalHorasMes += comp.totalHorasMes;

    return {
      id: emp.id,
      legajo: emp.legajo,
      nombreCompleto: `${emp.nombre} ${emp.apellido}`,
      puestoLabel: POSITION_CONFIG[emp.puesto].label,
      totalHoras: comp.totalHorasMes,
      francosAsignados: comp.totalFrancos,
      francosRequeridos: comp.francosRequeridos,
      turnosM,
      turnosT,
      turnosN,
      licenciasOVac,
      estadoLegal: comp.overallSeverity,
      lecturaConfirmada,
    };
  });

  const urgentDocs: UrgentDocumentReportRow[] = [];
  activeOps.forEach((emp) => {
    const sum = getEmployeeDocumentSummary(emp);
    sum.evaluated.forEach((doc) => {
      if (doc.estado === 'VENCIDO' || doc.estado === 'POR_VENCER') {
        urgentDocs.push({
          empleado: `${emp.nombre} ${emp.apellido}`,
          legajo: emp.legajo,
          puesto: POSITION_CONFIG[emp.puesto].label,
          documento: doc.titulo,
          vencimiento: doc.fechaVencimiento,
          estado: doc.estado,
          diasRestantes: doc.diasRestantes,
        });
      }
    });
  });

  const fleetRows: FleetReportRow[] = fleetUnits.map((u) => ({
    id: u.id,
    interno: u.interno,
    patente: u.patente,
    estado: u.estadoUnidad,
    demoraMinutos: u.demoraMinutos,
    kmTrackMe: u.kmRecorridosTrackMe,
    adherenciaPct: u.adherenciaPct,
    tramoActual: u.tramoActual,
  }));

  const adherenceValues = fleetUnits
    .map((u) => u.adherenciaPct)
    .filter((v): v is number => typeof v === 'number');
  const totalKmTrackMe = fleetUnits.reduce((acc, u) => acc + (u.kmRecorridosTrackMe || 0), 0);
  const demoraPromedioMin =
    fleetUnits.length > 0
      ? Math.round(
          fleetUnits.reduce((acc, u) => acc + u.demoraMinutos, 0) / fleetUnits.length
        )
      : 0;

  const bySystemMap: Record<MechanicalSystemType, WorkshopSystemStat> = {
    FRENOS_NEUMATICA: { sistema: 'FRENOS_NEUMATICA', label: SYSTEM_LABELS.FRENOS_NEUMATICA, total: 0, abiertas: 0, resueltas: 0 },
    MOTOR_TEMPERATURA: { sistema: 'MOTOR_TEMPERATURA', label: SYSTEM_LABELS.MOTOR_TEMPERATURA, total: 0, abiertas: 0, resueltas: 0 },
    PUERTAS_ACCESO: { sistema: 'PUERTAS_ACCESO', label: SYSTEM_LABELS.PUERTAS_ACCESO, total: 0, abiertas: 0, resueltas: 0 },
    TREN_DELANTERO_NEUMATICOS: { sistema: 'TREN_DELANTERO_NEUMATICOS', label: SYSTEM_LABELS.TREN_DELANTERO_NEUMATICOS, total: 0, abiertas: 0, resueltas: 0 },
    ELECTRICO_AIRE: { sistema: 'ELECTRICO_AIRE', label: SYSTEM_LABELS.ELECTRICO_AIRE, total: 0, abiertas: 0, resueltas: 0 },
  };

  incidents.forEach((inc) => {
    const entry = bySystemMap[inc.sistema];
    if (!entry) return;
    entry.total++;
    if (inc.estado === 'RESUELTA') entry.resueltas++;
    else entry.abiertas++;
  });

  return {
    year: roster.anio,
    month: roster.mes,
    monthLabel: `${MONTH_NAMES[roster.mes - 1]} ${roster.anio}`,
    daysInMonth,
    totalOperativos: activeOps.length,
    totalHorasMes,
    promedioHorasPorPersona:
      activeOps.length > 0 ? Math.round(totalHorasMes / activeOps.length) : 0,
    lecturasConfirmadas,
    tasaLecturaPct:
      activeOps.length > 0 ? Math.round((lecturasConfirmadas / activeOps.length) * 100) : 0,
    auditSummary,
    requestsStats: {
      total: suggestions.length,
      pendientes: suggestions.filter((s) => s.estado === 'PENDIENTE').length,
      aprobadas: suggestions.filter((s) => s.estado === 'APROBADA').length,
      rechazadas: suggestions.filter((s) => s.estado === 'RECHAZADA').length,
    },
    fleetStats: {
      totalUnidades: fleetUnits.length,
      enServicio: fleetUnits.filter((u) => u.estadoUnidad === 'EN_SERVICIO').length,
      conDemora: fleetUnits.filter((u) => u.estadoUnidad === 'CON_DEMORA').length,
      enTaller: fleetUnits.filter((u) => u.estadoUnidad === 'EN_TALLER').length,
      enReserva: fleetUnits.filter((u) => u.estadoUnidad === 'RESERVA').length,
      demoraPromedioMin,
      adherenciaPromedioPct:
        adherenceValues.length > 0
          ? Math.round(
              adherenceValues.reduce((a, b) => a + b, 0) / adherenceValues.length
            )
          : null,
      totalKmTrackMe,
    },
    workshopStats: {
      totalOrdenes: incidents.length,
      abiertas: incidents.filter((i) => i.estado === 'ABIERTA').length,
      enReparacion: incidents.filter((i) => i.estado === 'EN_REPARACION').length,
      resueltas: incidents.filter((i) => i.estado === 'RESUELTA').length,
      criticas: incidents.filter((i) => i.prioridad === 'CRITICA_PARADA').length,
      bySystem: Object.values(bySystemMap).sort((a, b) => b.total - a.total),
    },
    staffRows,
    fleetRows,
    urgentDocs,
    seasonalComparison: compareHistoricalVsRealSchedules(
      fleetUnits,
      detectSeasonalPeriodFromMonth(roster.mes)
    ),
  };
}
