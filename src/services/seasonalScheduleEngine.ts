import { FleetUnit } from '../types';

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
