import { describe, it, expect } from 'vitest';
import { INITIAL_FLEET_UNITS } from '../../data/seedData';
import {
  compareHistoricalVsRealSchedules,
  contrastTwoSpreadsheets,
  detectSeasonalPeriodFromMonth,
  parseTheoreticalRowsFromJson,
  recalibrateFleetTheoreticalTimes,
} from '../seasonalScheduleEngine';
import { parseTrackMeRowsFromJson } from '../trackmeImport';

describe('seasonalScheduleEngine - Contrastación Teórico Histórico vs Real Estacional', () => {
  it('detecta automáticamente la época del año según el mes', () => {
    expect(detectSeasonalPeriodFromMonth(1)).toBe('VERANO_RECESO');
    expect(detectSeasonalPeriodFromMonth(7)).toBe('VACACIONES_INVIERNO');
    expect(detectSeasonalPeriodFromMonth(12)).toBe('FIESTAS_DICIEMBRE');
    expect(detectSeasonalPeriodFromMonth(5)).toBe('CICLO_LECTIVO');
  });

  it('detecta desvíos crónicos y recalibra duracionTeoricaMin reduciendo la demora residual', () => {
    const summary = compareHistoricalVsRealSchedules(
      INITIAL_FLEET_UNITS,
      'FIESTAS_DICIEMBRE'
    );
    expect(summary.brechaPromedioMin).toBeGreaterThan(0);
    expect(summary.unidadesSubestimadasCount).toBeGreaterThan(0);

    const recalibrated = recalibrateFleetTheoreticalTimes(
      INITIAL_FLEET_UNITS,
      summary.comparisons
    );
    const delayedBefore = INITIAL_FLEET_UNITS.filter((u) => u.demoraMinutos >= 10).length;
    const delayedAfter = recalibrated.filter((u) => u.demoraMinutos >= 10).length;
    expect(delayedAfter).toBeLessThanOrEqual(delayedBefore);
  });

  it('parsea planilla teórica (Hora Salida/Llegada) y la contrasta con planilla TrackMe', () => {
    const theoreticalRows = parseTheoreticalRowsFromJson(
      [
        { Interno: '101', 'Hora Salida': '06:00', 'Hora Llegada': '06:50' },
        { Interno: '102', 'Tiempo Teórico (min)': 48 },
      ],
      INITIAL_FLEET_UNITS
    );
    expect(theoreticalRows.length).toBe(2);
    expect(theoreticalRows[0].duracionTeoricaMin).toBe(50);

    const trackMePreview = parseTrackMeRowsFromJson(
      [
        { Interno: '101', 'Demora (min)': 14, 'Km Recorridos': 200 },
        { Interno: '102', 'Demora (min)': 10, 'Km Recorridos': 190 },
      ],
      INITIAL_FLEET_UNITS
    );

    const result = contrastTwoSpreadsheets({
      theoreticalRows,
      trackMePreview,
      fleetUnits: INITIAL_FLEET_UNITS,
      season: 'CICLO_LECTIVO',
    });

    const comp101 = result.summary.comparisons.find((c) => c.unitId === INITIAL_FLEET_UNITS[0].id)!;
    expect(comp101.teoricoHistoricoMin).toBe(50);
    expect(comp101.realMedidoMin).toBe(64);
    expect(comp101.brechaMin).toBeGreaterThan(0);
  });
});
