import { describe, it, expect } from 'vitest';
import { INITIAL_FLEET_UNITS } from '../../data/seedData';
import { aggregateTrackMePreviews, parseTrackMeRowsFromJson } from '../trackmeImport';
import {
  accumulateSeasonalProfile,
  applySeasonalProfileToFleet,
} from '../seasonalProfileStore';
import { compareHistoricalVsRealSchedules } from '../seasonalScheduleEngine';

describe('Multi-archivo TrackMe y Perfiles Estacionales Acumulativos', () => {
  it('promedia múltiples reportes diarios de TrackMe por unidad', () => {
    const day1 = parseTrackMeRowsFromJson(
      [{ Interno: '101', 'Demora (min)': 10, 'Velocidad (km/h)': 24 }],
      INITIAL_FLEET_UNITS
    );
    const day2 = parseTrackMeRowsFromJson(
      [{ Interno: '101', 'Demora (min)': 20, 'Velocidad (km/h)': 16 }],
      INITIAL_FLEET_UNITS
    );

    const aggregated = aggregateTrackMePreviews([day1, day2]);
    const row101 = aggregated.matchedRows.find((r) => r.unitId === INITIAL_FLEET_UNITS[0].id)!;
    expect(row101.demoraMinutos).toBe(15);
    expect(row101.velocidadKmh).toBe(20);
    expect(row101.sampleCount).toBe(2);
    expect(aggregated.filesProcessedCount).toBe(2);
  });

  it('acumula incrementalmente muestras estacionales y las aplica en 1 clic a la flota', () => {
    const summaryDay1 = compareHistoricalVsRealSchedules(
      INITIAL_FLEET_UNITS,
      'FIESTAS_DICIEMBRE'
    );
    const map1 = accumulateSeasonalProfile(
      'FIESTAS_DICIEMBRE',
      summaryDay1.comparisons,
      1,
      {}
    );

    // Simulamos un lote de 9 días más al cierre del período (6 de enero)
    const boostedUnits = INITIAL_FLEET_UNITS.map((u) => ({
      ...u,
      duracionTransitoRealMin: u.duracionTeoricaMin + 20,
    }));
    const summaryBatch = compareHistoricalVsRealSchedules(
      boostedUnits,
      'FIESTAS_DICIEMBRE'
    );
    const map2 = accumulateSeasonalProfile(
      'FIESTAS_DICIEMBRE',
      summaryBatch.comparisons,
      9,
      map1
    );

    const profile = map2.FIESTAS_DICIEMBRE!;
    expect(profile.totalBatches).toBe(2);
    expect(profile.totalSampleDays).toBe(10);

    const applied = applySeasonalProfileToFleet(INITIAL_FLEET_UNITS, profile);
    expect(applied[0].ultimaActualizacion).toBe('Perfil 10d');
    expect(applied[0].duracionTeoricaOriginalMin).toBeDefined();
  });
});
