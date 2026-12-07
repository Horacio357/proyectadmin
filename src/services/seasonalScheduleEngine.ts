import { FleetUnit } from '../types';
import {
  applyTrackMeReportToFleet,
  extractExcelRowsWithAutoHeader,
  TrackMeImportPreview,
} from './trackmeImport';

export type SeasonalPeriod =
  | 'VERANO_RECESO'
  | 'CICLO_LECTIVO'
  | 'VACACIONES_INVIERNO'
  | 'FIESTAS_DICIEMBRE';

export interface SeasonDefinition {
  id: SeasonalPeriod;
  label: string;
  shortLabel: string;
  monthsLabel: string;
  trafficFactor: number;
  description: string;
}

export const SEASON_CONFIG: Record<SeasonalPeriod, SeasonDefinition> = {
  VERANO_RECESO: {
    id: 'VERANO_RECESO',
    label: 'Receso de Verano',
    shortLabel: 'Verano',
    monthsLabel: 'Ene – Feb',
    trafficFactor: 0.85,
    description: 'Sin transporte escolar; menor congestión en accesos y centro.',
  },
  CICLO_LECTIVO: {
    id: 'CICLO_LECTIVO',
    label: 'Ciclo Lectivo Normal',
    shortLabel: 'Ciclo Lectivo',
    monthsLabel: 'Mar – Jun / Ago – Nov',
    trafficFactor: 1.15,
    description: 'Picos escolares y laborales completos en Diagonal y Terminal.',
  },
  VACACIONES_INVIERNO: {
    id: 'VACACIONES_INVIERNO',
    label: 'Vacaciones de Invierno',
    shortLabel: 'Invierno',
    monthsLabel: 'Jul',
    trafficFactor: 0.95,
    description: 'Baja el flujo escolar pero aumenta el movimiento comercial/turístico.',
  },
  FIESTAS_DICIEMBRE: {
    id: 'FIESTAS_DICIEMBRE',
    label: 'Diciembre / Fiestas',
    shortLabel: 'Fiestas Dic.',
    monthsLabel: 'Dic',
    trafficFactor: 1.3,
    description: 'Máxima congestión comercial de fin de año en zona céntrica.',
  },
};

export type ScheduleGapStatus = 'SUBESTIMADO_CRONICO' | 'AJUSTE_LEVE' | 'OPTIMO';

export interface UnitScheduleComparison {
  unitId: string;
  interno: string;
  patente: string;
  teoricoHistoricoMin: number;
  realMedidoMin: number;
  sugeridoEstacionalMin: number;
  brechaMin: number;
  brechaPct: number;
  status: ScheduleGapStatus;
}

export interface FleetSeasonalComparisonSummary {
  season: SeasonDefinition;
  promedioTeoricoHistoricoMin: number;
  promedioRealMedidoMin: number;
  promedioSugeridoEstacionalMin: number;
  brechaPromedioMin: number;
  unidadesSubestimadasCount: number;
  comparisons: UnitScheduleComparison[];
}

export function detectSeasonalPeriodFromMonth(month: number): SeasonalPeriod {
  if (month === 1 || month === 2) return 'VERANO_RECESO';
  if (month === 7) return 'VACACIONES_INVIERNO';
  if (month === 12) return 'FIESTAS_DICIEMBRE';
  return 'CICLO_LECTIVO';
}

/**
 * Contrasta los tiempos teóricos históricos de la empresa (`duracionTeoricaMin`)
 * contra la circulación real medida (`duracionTransitoRealMin` / TrackMe / Google Maps)
 * ponderada por la época del año seleccionada.
 */
export function compareHistoricalVsRealSchedules(
  fleetUnits: FleetUnit[],
  season: SeasonalPeriod,
  liveRouteDurationMin?: number
): FleetSeasonalComparisonSummary {
  const seasonDef = SEASON_CONFIG[season];
  const activeUnits = fleetUnits.filter((u) => u.estadoUnidad !== 'RESERVA');
  const targetUnits = activeUnits.length > 0 ? activeUnits : fleetUnits;

  const comparisons: UnitScheduleComparison[] = targetUnits.map((unit) => {
    const teoricoHistoricoMin = unit.duracionTeoricaMin;
    const measuredBase =
      liveRouteDurationMin && liveRouteDurationMin > 0
        ? Math.round((unit.duracionTransitoRealMin + liveRouteDurationMin) / 2)
        : unit.duracionTransitoRealMin;

    // Ajuste estacional sobre la demora observada respecto al histórico base
    const observedDelta = Math.max(0, measuredBase - teoricoHistoricoMin);
    const seasonalDelta = Math.round(observedDelta * seasonDef.trafficFactor);
    const realMedidoMin = Math.max(teoricoHistoricoMin, measuredBase);
    const sugeridoEstacionalMin = teoricoHistoricoMin + seasonalDelta;
    const brechaMin = sugeridoEstacionalMin - teoricoHistoricoMin;
    const brechaPct =
      teoricoHistoricoMin > 0 ? Math.round((brechaMin / teoricoHistoricoMin) * 100) : 0;

    let status: ScheduleGapStatus = 'OPTIMO';
    if (brechaMin >= 8) {
      status = 'SUBESTIMADO_CRONICO';
    } else if (brechaMin >= 4) {
      status = 'AJUSTE_LEVE';
    }

    return {
      unitId: unit.id,
      interno: unit.interno,
      patente: unit.patente,
      teoricoHistoricoMin,
      realMedidoMin,
      sugeridoEstacionalMin,
      brechaMin,
      brechaPct,
      status,
    };
  });

  const count = Math.max(comparisons.length, 1);
  const promedioTeoricoHistoricoMin = Math.round(
    comparisons.reduce((acc, c) => acc + c.teoricoHistoricoMin, 0) / count
  );
  const promedioRealMedidoMin = Math.round(
    comparisons.reduce((acc, c) => acc + c.realMedidoMin, 0) / count
  );
  const promedioSugeridoEstacionalMin = Math.round(
    comparisons.reduce((acc, c) => acc + c.sugeridoEstacionalMin, 0) / count
  );

  return {
    season: seasonDef,
    promedioTeoricoHistoricoMin,
    promedioRealMedidoMin,
    promedioSugeridoEstacionalMin,
    brechaPromedioMin: promedioSugeridoEstacionalMin - promedioTeoricoHistoricoMin,
    unidadesSubestimadasCount: comparisons.filter((c) => c.status === 'SUBESTIMADO_CRONICO')
      .length,
    comparisons,
  };
}

/**
 * Recalibra `duracionTeoricaMin` de la flota usando el tiempo estacional sugerido
 * y recalcula la demora residual respecto al nuevo tiempo base realista.
 */
export function recalibrateFleetTheoreticalTimes(
  fleetUnits: FleetUnit[],
  comparisons: UnitScheduleComparison[]
): FleetUnit[] {
  const byId = new Map<string, UnitScheduleComparison>();
  comparisons.forEach((c) => byId.set(c.unitId, c));
  const nowLabel = new Date().toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return fleetUnits.map((unit) => {
    const comp = byId.get(unit.id);
    if (!comp) return unit;

    const newTheoretical = comp.sugeridoEstacionalMin;
    const residualDelay = Math.max(0, unit.duracionTransitoRealMin - newTheoretical);
    const nextCongestion =
      residualDelay >= 12
        ? 'CONGESTION_CRITICA'
        : residualDelay >= 5
        ? 'MODERADO'
        : 'FLUIDO';
    const nextStatus =
      unit.estadoUnidad === 'EN_TALLER' || unit.estadoUnidad === 'RESERVA'
        ? unit.estadoUnidad
        : residualDelay >= 10
        ? 'CON_DEMORA'
        : 'EN_SERVICIO';

    return {
      ...unit,
      duracionTeoricaMin: newTheoretical,
      demoraMinutos: residualDelay,
      nivelCongestion: nextCongestion,
      estadoUnidad: nextStatus,
      ultimaActualizacion: `Recalibrado ${nowLabel}`,
    };
  });
}

export interface ParsedTheoreticalRow {
  unitId: string;
  interno: string;
  patente: string;
  duracionTeoricaMin: number;
  horarioSalida?: string;
  horarioLlegada?: string;
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function pickCol(row: Record<string, unknown>, aliases: string[]): unknown {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const exact = keys.find((k) => normalizeHeaderKey(k) === alias);
    if (exact !== undefined && row[exact] !== undefined && row[exact] !== '') return row[exact];
  }
  for (const alias of aliases) {
    const partial = keys.find((k) => normalizeHeaderKey(k).includes(alias));
    if (partial !== undefined && row[partial] !== undefined && row[partial] !== '') {
      return row[partial];
    }
  }
  return undefined;
}

function parseTimeToMinutes(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number' && raw >= 0 && raw < 1) {
    return Math.round(raw * 24 * 60);
  }
  const match = String(raw).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return undefined;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
    return hh * 60 + mm;
  }
  return undefined;
}

/**
 * Parsea la planilla de Horarios Teóricos Históricos de la empresa.
 * Soporta duración directa en minutos ("Tiempo Teorico", "Duracion") o cálculo automático desde "Hora Salida" y "Hora Llegada".
 */
export function parseTheoreticalRowsFromJson(
  rawRows: Record<string, unknown>[],
  existingUnits: FleetUnit[]
): ParsedTheoreticalRow[] {
  const results: ParsedTheoreticalRow[] = [];
  const seen = new Set<string>();

  for (const row of rawRows) {
    const rawInterno = pickCol(row, ['interno', 'coche', 'movil', 'unidad', 'bus']);
    const rawPatente = pickCol(row, ['patente', 'dominio', 'placa', 'matricula']);
    const digits = String(rawInterno || '').replace(/[^\d]/g, '');
    const patNorm = String(rawPatente || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

    if (!digits && !patNorm) continue;

    const unit = existingUnits.find((u) => {
      const uDigits = u.interno.replace(/[^\d]/g, '');
      const uPat = u.patente.toUpperCase().replace(/[^A-Z0-9]/g, '');
      return (digits && uDigits === digits) || (patNorm && uPat === patNorm);
    });
    const targetUnitId = unit ? unit.id : `unit-trackme-${digits || patNorm}`;
    if (seen.has(targetUnitId)) continue;

    const rawDuration = pickCol(row, [
      'tiempo teorico',
      'duracion teorica',
      'vuelta teorica',
      'duracion',
      'teorico',
      'minutos',
    ]);
    const rawSalida = pickCol(row, ['hora salida', 'salida', 'inicio']);
    const rawLlegada = pickCol(row, ['hora llegada', 'llegada', 'fin']);

    let duracionMin: number | undefined;
    if (rawDuration !== undefined) {
      const n = Number(String(rawDuration).replace(',', '.').replace(/[^\d.-]/g, ''));
      if (Number.isFinite(n) && n > 0) duracionMin = Math.round(n);
    }

    if (duracionMin === undefined) {
      const startMin = parseTimeToMinutes(rawSalida);
      const endMin = parseTimeToMinutes(rawLlegada);
      if (startMin !== undefined && endMin !== undefined) {
        duracionMin = endMin >= startMin ? endMin - startMin : 24 * 60 - startMin + endMin;
      }
    }

    if (!duracionMin || duracionMin <= 0) continue;

    seen.add(targetUnitId);
    results.push({
      unitId: targetUnitId,
      interno: unit ? unit.interno : `Interno #${digits || String(rawInterno || '').trim()}`,
      patente: unit ? unit.patente : rawPatente ? String(rawPatente).trim() : 'S/D',
      duracionTeoricaMin: duracionMin,
      horarioSalida: rawSalida ? String(rawSalida).trim() : undefined,
      horarioLlegada: rawLlegada ? String(rawLlegada).trim() : undefined,
    });
  }

  return results;
}

export async function parseTheoreticalScheduleExcel(
  file: File,
  existingUnits: FleetUnit[]
): Promise<ParsedTheoreticalRow[]> {
  const rows = await extractExcelRowsWithAutoHeader(file, [
    'interno',
    'coche',
    'movil',
    'unidad',
    'patente',
    'tiempo',
    'duracion',
    'salida',
    'llegada',
    'teorico',
  ]);
  return parseTheoreticalRowsFromJson(rows, existingUnits);
}

export async function downloadTheoreticalTemplateExcel(fleetUnits: FleetUnit[]): Promise<void> {
  const XLSX = await import('xlsx');
  const rows = fleetUnits.slice(0, 8).map((u, idx) => ({
    Interno: u.interno.replace(/[^\d]/g, '') || `${101 + idx}`,
    Patente: u.patente,
    Linea: u.linea,
    'Hora Salida': '06:00',
    'Hora Llegada': `06:${String(u.duracionTeoricaMin).padStart(2, '0')}`,
    'Tiempo Teórico (min)': u.duracionTeoricaMin,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Horarios Teoricos');
  XLSX.writeFile(wb, 'Plantilla_Horarios_Teoricos_Empresa.xlsx');
}

/**
 * Cruza la planilla de Horarios Teóricos de la empresa contra la planilla de TrackMe
 * y devuelve la comparativa estacional + la flota lista para recalibrar.
 */
export function contrastTwoSpreadsheets(params: {
  theoreticalRows: ParsedTheoreticalRow[];
  trackMePreview: TrackMeImportPreview;
  fleetUnits: FleetUnit[];
  season: SeasonalPeriod;
}): {
  summary: FleetSeasonalComparisonSummary;
  mergedFleetUnits: FleetUnit[];
} {
  const { theoreticalRows, trackMePreview, fleetUnits, season } = params;
  const theoById = new Map<string, ParsedTheoreticalRow>();
  theoreticalRows.forEach((r) => theoById.set(r.unitId, r));

  // 1. Aplicar primero las demoras reales y métricas de TrackMe
  const withTrackMe = applyTrackMeReportToFleet(trackMePreview, fleetUnits);

  // 2. Sobrescribir duracionTeoricaMin con la planilla Teórica subida y recalcular duracionTransitoRealMin
  const mergedFleetUnits = withTrackMe.map((unit) => {
    const theo = theoById.get(unit.id);
    if (!theo) return unit;
    return {
      ...unit,
      duracionTeoricaMin: theo.duracionTeoricaMin,
      duracionTransitoRealMin: theo.duracionTeoricaMin + unit.demoraMinutos,
    };
  });

  const summary = compareHistoricalVsRealSchedules(mergedFleetUnits, season);
  return { summary, mergedFleetUnits };
}

