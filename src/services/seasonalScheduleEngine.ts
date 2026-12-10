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
  relevoImpactoMin: number;
  relevoRiesgo: 'EN_HORARIO' | 'DESFASADO' | 'CRITICO';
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

export interface HeadwaySimulationResult {
  targetHeadwayMin: number;
  teoricoCochesNecesarios: number;
  sugeridoCochesNecesarios: number;
  cochesAdicionales: number;
  unidadesActivasEvaluadas: number;
}

export function detectSeasonalPeriodFromMonth(month: number): SeasonalPeriod {
  if (month === 1 || month === 2) return 'VERANO_RECESO';
  if (month === 7) return 'VACACIONES_INVIERNO';
  if (month === 12) return 'FIESTAS_DICIEMBRE';
  return 'CICLO_LECTIVO';
}

/**
 * Calcula cuántos coches se necesitan para sostener una frecuencia objetivo (min)
 * comparando el teórico histórico contra el sugerido estacional.
 */
export function calculateHeadwayRequirements(
  summary: FleetSeasonalComparisonSummary,
  targetHeadwayMin: number
): HeadwaySimulationResult {
  const safeHeadway = Math.max(1, Math.round(targetHeadwayMin));
  const teoricoCochesNecesarios = Math.max(
    1,
    Math.ceil(summary.promedioTeoricoHistoricoMin / safeHeadway)
  );
  const sugeridoCochesNecesarios = Math.max(
    1,
    Math.ceil(summary.promedioSugeridoEstacionalMin / safeHeadway)
  );
  return {
    targetHeadwayMin: safeHeadway,
    teoricoCochesNecesarios,
    sugeridoCochesNecesarios,
    cochesAdicionales: Math.max(0, sugeridoCochesNecesarios - teoricoCochesNecesarios),
    unidadesActivasEvaluadas: summary.comparisons.length,
  };
}

/**
 * Contrasta los tiempos teóricos históricos de la empresa (`duracionTeoricaOriginalMin ?? duracionTeoricaMin`)
 * contra la circulación real medida (`duracionTransitoRealMin` / TrackMe)
 * ponderada por la época del año seleccionada, sin diluir mediciones reales.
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
    const teoricoHistoricoMin = unit.duracionTeoricaOriginalMin ?? unit.duracionTeoricaMin;
    const measuredBase =
      unit.duracionTransitoRealMin > 0
        ? unit.duracionTransitoRealMin
        : liveRouteDurationMin && liveRouteDurationMin > 0
        ? liveRouteDurationMin
        : teoricoHistoricoMin;

    // Ajuste estacional sobre la demora observada respecto al histórico base
    const realMedidoMin = Math.max(teoricoHistoricoMin, measuredBase);
    const observedDelta = Math.max(0, realMedidoMin - teoricoHistoricoMin);
    const seasonalDelta = Math.round(observedDelta * seasonDef.trafficFactor);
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

    const relevoRiesgo =
      brechaMin >= 8 ? 'CRITICO' : brechaMin >= 4 ? 'DESFASADO' : 'EN_HORARIO';

    return {
      unitId: unit.id,
      interno: unit.interno,
      patente: unit.patente,
      teoricoHistoricoMin,
      realMedidoMin,
      sugeridoEstacionalMin,
      brechaMin,
      brechaPct,
      relevoImpactoMin: brechaMin,
      relevoRiesgo,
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
      duracionTeoricaOriginalMin: unit.duracionTeoricaOriginalMin ?? unit.duracionTeoricaMin,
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

/**
 * Parsea planillas matriciales reales de horarios de línea (como "TAFI VIEJO NUEVO.xlsx"),
 * donde las columnas son los Servicios/Coches (1, 2, 3, ..., K. 1, LOMAS) y las filas son paradas con horas en fracción de día.
 */
export function parseMatrixTimetableFromSheetMatrix(
  matrix: unknown[][],
  existingUnits: FleetUnit[]
): ParsedTheoreticalRow[] {
  if (!matrix.length) return [];

  // 1. Buscar la fila de cabecera con los números de servicio/coche (ej. 1, 2, 3, 4, 5...)
  let headerRowIdx = -1;
  let serviceCols: { colIdx: number; label: string; numericId: number | null }[] = [];

  for (let r = 0; r < Math.min(matrix.length, 12); r++) {
    const row = matrix[r] || [];
    const candidates: { colIdx: number; label: string; numericId: number | null }[] = [];
    for (let c = 1; c < row.length; c++) {
      const val = String(row[c] ?? '').trim();
      if (!val) continue;
      const isNum = /^\d{1,3}$/.test(val);
      const isServiceTag = /^(k\.?\s*\d+|lomas|serv)/i.test(val);
      if (isNum || isServiceTag) {
        candidates.push({
          colIdx: c,
          label: val,
          numericId: isNum ? Number(val) : null,
        });
      }
    }
    if (candidates.length >= 3) {
      headerRowIdx = r;
      serviceCols = candidates;
      break;
    }
  }

  if (headerRowIdx === -1 || serviceCols.length === 0) return [];

  // 2. Detectar columna de nombres de paradas (usualmente col 1 o col 0)
  let stopColIdx = 1;
  for (let c = 0; c <= 2; c++) {
    let textCount = 0;
    for (let r = headerRowIdx + 1; r < Math.min(matrix.length, headerRowIdx + 20); r++) {
      const val = String(matrix[r]?.[c] ?? '').trim();
      if (val && isNaN(Number(val))) textCount++;
    }
    if (textCount >= 3) {
      stopColIdx = c;
      break;
    }
  }

  const results: ParsedTheoreticalRow[] = [];

  for (const svc of serviceCols) {
    const points: { stop: string; min: number }[] = [];
    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const stopName = String(matrix[r]?.[stopColIdx] ?? '').trim().toUpperCase();
      const timeMin = parseTimeToMinutes(matrix[r]?.[svc.colIdx]);
      if (timeMin !== undefined) {
        points.push({ stop: stopName, min: timeMin });
      }
    }

    if (points.length < 2) continue;

    // Calcular duración promedio de media vuelta entre cabeceras (TERMINAL <-> TAFI VIEJO / PERU NORTE)
    const legDurations: number[] = [];
    let legStartMin: number | null = null;
    let legStartType: 'TERMINAL' | 'TAFI' | null = null;

    for (const pt of points) {
      const isTerminal = pt.stop.includes('TERMINAL');
      const isTafi = pt.stop.includes('TAFI') || pt.stop.includes('PERU NORTE');

      if (!isTerminal && !isTafi) continue;
      const currentType = isTerminal ? 'TERMINAL' : 'TAFI';

      if (legStartMin === null || legStartType === currentType) {
        legStartMin = pt.min;
        legStartType = currentType;
      } else {
        const diff = pt.min >= legStartMin ? pt.min - legStartMin : 24 * 60 - legStartMin + pt.min;
        if (diff >= 20 && diff <= 120) {
          legDurations.push(diff);
        }
        legStartMin = pt.min;
        legStartType = currentType;
      }
    }

    let avgLegMin: number | undefined;
    if (legDurations.length > 0) {
      avgLegMin = Math.round(legDurations.reduce((a, b) => a + b, 0) / legDurations.length);
    } else {
      const first = points[0].min;
      const last = points[Math.min(points.length - 1, 8)].min;
      const diff = last >= first ? last - first : 24 * 60 - first + last;
      if (diff >= 15 && diff <= 120) avgLegMin = diff;
    }

    if (!avgLegMin) continue;

    // Emparejar con existingUnits (por número exacto o mapeando Servicio 1..N -> Interno #101..#10N)
    let matchedUnit = svc.numericId
      ? existingUnits.find(
          (u) =>
            u.interno.replace(/[^\d]/g, '') === String(svc.numericId) ||
            u.interno.replace(/[^\d]/g, '') === String(100 + svc.numericId!)
        )
      : undefined;

    if (!matchedUnit && svc.numericId && svc.numericId >= 1 && svc.numericId <= existingUnits.length) {
      matchedUnit = existingUnits[svc.numericId - 1];
    }

    const firstPt = points[0];
    const unitId = matchedUnit ? matchedUnit.id : `unit-svc-${svc.label.replace(/\s+/g, '_')}`;
    if (results.some((r) => r.unitId === unitId)) continue;

    results.push({
      unitId,
      interno: matchedUnit ? matchedUnit.interno : `Servicio ${svc.label}`,
      patente: matchedUnit ? matchedUnit.patente : `Línea 131 (${svc.label})`,
      duracionTeoricaMin: avgLegMin,
      horarioSalida: `${String(Math.floor(firstPt.min / 60)).padStart(2, '0')}:${String(firstPt.min % 60).padStart(2, '0')}`,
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
  const tabular = parseTheoreticalRowsFromJson(rows, existingUnits);
  if (tabular.length > 0) return tabular;

  // Fallback a planilla matricial de horarios por servicio (ej. TAFI VIEJO NUEVO.xlsx)
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  for (const sheetName of wb.SheetNames) {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], {
      header: 1,
      defval: '',
    });
    const parsedMatrix = parseMatrixTimetableFromSheetMatrix(matrix, existingUnits);
    if (parsedMatrix.length > 0) return parsedMatrix;
  }

  return [];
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
  const existingIds = new Set(withTrackMe.map((u) => u.id));
  const trackMeById = new Map(trackMePreview.matchedRows.map((r) => [r.unitId, r]));

  // 2. Sobrescribir duracionTeoricaMin con la planilla Teórica subida y recalcular duracionTransitoRealMin
  const updatedExisting = withTrackMe.map((unit) => {
    const theo = theoById.get(unit.id);
    if (!theo) return unit;
    return {
      ...unit,
      duracionTeoricaMin: theo.duracionTeoricaMin,
      duracionTeoricaOriginalMin: theo.duracionTeoricaMin,
      duracionTransitoRealMin: theo.duracionTeoricaMin + unit.demoraMinutos,
    };
  });

  // 3. Incluir servicios nuevos detectados en la planilla teórica (ej. Servicio 9, K. 1, LOMAS)
  const newServiceUnits: FleetUnit[] = theoreticalRows
    .filter((theo) => !existingIds.has(theo.unitId))
    .map((theo) => {
      const tm = trackMeById.get(theo.unitId);
      const delay = tm ? tm.demoraMinutos : 0;
      return {
        id: theo.unitId,
        interno: theo.interno,
        patente: theo.patente,
        linea: theo.patente.includes('Línea') ? theo.patente : 'Línea 131',
        corredor: 'Tafí Viejo ↔ San Miguel de Tucumán',
        estadoUnidad: delay >= 10 ? 'CON_DEMORA' : 'EN_SERVICIO',
        lat: tm?.lat ?? -26.732,
        lng: tm?.lng ?? -65.258,
        velocidadKmh: tm?.velocidadKmh ?? 32,
        duracionTeoricaMin: theo.duracionTeoricaMin,
        duracionTeoricaOriginalMin: theo.duracionTeoricaMin,
        duracionTransitoRealMin: theo.duracionTeoricaMin + delay,
        demoraMinutos: delay,
        nivelCongestion:
          delay >= 12 ? 'CONGESTION_CRITICA' : delay >= 5 ? 'MODERADO' : 'FLUIDO',
        tramoActual:
          tm?.tramoActual ??
          (theo.horarioSalida
            ? `Salida diagrama ${theo.horarioSalida}`
            : 'Diagrama importado (sin telemetría TrackMe)'),
        cabeceraRelevo: 'Cabecera Tafí Viejo',
        horarioRelevoTeoricoM_T: '14:00',
        horarioRelevoTeoricoT_N: '22:00',
        ultimaActualizacion: tm ? 'TrackMe + Teórico' : 'Diagrama Teórico',
      };
    });

  const mergedFleetUnits = [...updatedExisting, ...newServiceUnits];
  const summary = compareHistoricalVsRealSchedules(mergedFleetUnits, season);
  return { summary, mergedFleetUnits };
}

