import { describe, it, expect } from 'vitest';
import { INITIAL_FLEET_UNITS } from '../../data/seedData';
import {
  compareHistoricalVsRealSchedules,
  detectSeasonalPeriodFromMonth,
  recalibrateFleetTheoreticalTimes,
} from '../seasonalScheduleEngine';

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
});
