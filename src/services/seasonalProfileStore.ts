import { FleetUnit } from '../types';
import {
  SeasonalPeriod,
  UnitScheduleComparison,
} from './seasonalScheduleEngine';

const STORAGE_KEY = 'ts_seasonal_profiles_v1';

export interface SeasonalUnitSample {
  unitId: string;
  interno: string;
  patente: string;
  teoricoHistoricoMin: number;
  avgRealMedidoMin: number;
  avgSugeridoMin: number;
  sampleCount: number;
}

export interface SavedSeasonalProfile {
  seasonId: SeasonalPeriod;
  totalBatches: number;
  totalSampleDays: number;
  lastUpdatedIso: string;
  units: Record<string, SeasonalUnitSample>;
}

export type SeasonalProfileMap = Partial<Record<SeasonalPeriod, SavedSeasonalProfile>>;

function isStorageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadSeasonalProfiles(): SeasonalProfileMap {
  if (!isStorageAvailable()) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SeasonalProfileMap) : {};
  } catch {
    return {};
  }
}

function persistProfiles(profiles: SeasonalProfileMap): void {
  if (!isStorageAvailable()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignorar error de cuota si localStorage está lleno
  }
}

/**
 * Acumula muestras de TrackMe/contrastación en el perfil histórico de una época del año,
 * calculando un promedio ponderado incremental para pulir los horarios a lo largo del año.
 */
export function accumulateSeasonalProfile(
  seasonId: SeasonalPeriod,
  comparisons: UnitScheduleComparison[],
  sampleDaysWeight = 1,
  currentProfiles?: SeasonalProfileMap
): SeasonalProfileMap {
  const baseMap = currentProfiles ?? loadSeasonalProfiles();
  const prev = baseMap[seasonId];
  const weight = Math.max(1, Math.round(sampleDaysWeight));
  const nextUnits: Record<string, SeasonalUnitSample> = { ...(prev?.units ?? {}) };

  for (const comp of comparisons) {
    const existing = nextUnits[comp.unitId];
    if (!existing) {
      nextUnits[comp.unitId] = {
        unitId: comp.unitId,
        interno: comp.interno,
        patente: comp.patente,
        teoricoHistoricoMin: comp.teoricoHistoricoMin,
        avgRealMedidoMin: comp.realMedidoMin,
        avgSugeridoMin: comp.sugeridoEstacionalMin,
        sampleCount: weight,
      };
    } else {
      const totalW = existing.sampleCount + weight;
      nextUnits[comp.unitId] = {
        unitId: comp.unitId,
        interno: comp.interno,
        patente: comp.patente,
        teoricoHistoricoMin: comp.teoricoHistoricoMin,
        avgRealMedidoMin: Math.round(
          (existing.avgRealMedidoMin * existing.sampleCount + comp.realMedidoMin * weight) / totalW
        ),
        avgSugeridoMin: Math.round(
          (existing.avgSugeridoMin * existing.sampleCount + comp.sugeridoEstacionalMin * weight) /
            totalW
        ),
        sampleCount: totalW,
      };
    }
  }

  const nextProfile: SavedSeasonalProfile = {
    seasonId,
    totalBatches: (prev?.totalBatches ?? 0) + 1,
    totalSampleDays: (prev?.totalSampleDays ?? 0) + weight,
    lastUpdatedIso: new Date().toISOString(),
    units: nextUnits,
  };

  const updatedMap: SeasonalProfileMap = {
    ...baseMap,
    [seasonId]: nextProfile,
  };

  persistProfiles(updatedMap);
  return updatedMap;
}

/**
 * Aplica un perfil estacional pulido a la flota actual en 1 clic.
 */
export function applySeasonalProfileToFleet(
  fleetUnits: FleetUnit[],
  profile: SavedSeasonalProfile
): FleetUnit[] {
  return fleetUnits.map((unit) => {
    const saved = profile.units[unit.id];
    if (!saved) return unit;

    const residualDelay = Math.max(0, saved.avgRealMedidoMin - saved.avgSugeridoMin);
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
      duracionTeoricaOriginalMin:
        unit.duracionTeoricaOriginalMin ?? saved.teoricoHistoricoMin,
      duracionTeoricaMin: saved.avgSugeridoMin,
      duracionTransitoRealMin: saved.avgRealMedidoMin,
      demoraMinutos: residualDelay,
      nivelCongestion: nextCongestion,
      estadoUnidad: nextStatus,
      ultimaActualizacion: `Perfil ${profile.totalSampleDays}d`,
    };
  });
}

export function clearSeasonalProfile(
  seasonId: SeasonalPeriod,
  currentProfiles?: SeasonalProfileMap
): SeasonalProfileMap {
  const baseMap = { ...(currentProfiles ?? loadSeasonalProfiles()) };
  delete baseMap[seasonId];
  persistProfiles(baseMap);
  return baseMap;
}
