import { describe, it, expect } from 'vitest';
import { INITIAL_FLEET_UNITS } from '../../data/seedData';
import {
  calculateHeadwayRequirements,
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

  it('detecta desvíos crónicos, preserva duracionTeoricaOriginalMin al recalibrar y reduce demora residual', () => {
    const summary = compareHistoricalVsRealSchedules(
      INITIAL_FLEET_UNITS,
      'FIESTAS_DICIEMBRE',
      56
    );
    expect(summary.brechaPromedioMin).toBeGreaterThan(0);
    expect(summary.unidadesSubestimadasCount).toBeGreaterThan(0);

    // No diluye unit.duracionTransitoRealMin con liveRouteDurationMin = 56
    const firstActive = INITIAL_FLEET_UNITS.find((u) => u.estadoUnidad !== 'RESERVA')!;
    const compFirst = summary.comparisons.find((c) => c.unitId === firstActive.id)!;
    expect(compFirst.realMedidoMin).toBe(
      Math.max(firstActive.duracionTeoricaMin, firstActive.duracionTransitoRealMin)
    );

    const recalibrated = recalibrateFleetTheoreticalTimes(
      INITIAL_FLEET_UNITS,
      summary.comparisons
    );
    const delayedBefore = INITIAL_FLEET_UNITS.filter((u) => u.demoraMinutos >= 10).length;
    const delayedAfter = recalibrated.filter((u) => u.demoraMinutos >= 10).length;
    expect(delayedAfter).toBeLessThanOrEqual(delayedBefore);

    // Al comparar nuevamente post-recalibración, la brecha contra el Teórico Histórico se mantiene
    const postSummary = compareHistoricalVsRealSchedules(recalibrated, 'FIESTAS_DICIEMBRE');
    expect(postSummary.brechaPromedioMin).toBe(summary.brechaPromedioMin);
  });

  it('parsea planilla teórica (Hora Salida/Llegada), contrasta con TrackMe y conserva servicios nuevos', () => {
    const theoreticalRows = parseTheoreticalRowsFromJson(
      [
        { Interno: '101', 'Hora Salida': '06:00', 'Hora Llegada': '06:50' },
        { Interno: '102', 'Tiempo Teórico (min)': 48 },
        { Interno: '999', 'Tiempo Teórico (min)': 60 },
      ],
      INITIAL_FLEET_UNITS
    );
    expect(theoreticalRows.length).toBeGreaterThanOrEqual(2);
    expect(theoreticalRows[0].duracionTeoricaMin).toBe(50);

    // Simulamos un servicio extra tipo matriz que no existe en INITIAL_FLEET_UNITS
    const rowsWithExtra = [
      ...theoreticalRows,
      {
        unitId: 'unit-svc-K._1',
        interno: 'Servicio K. 1',
        patente: 'Línea 131 (K. 1)',
        duracionTeoricaMin: 58,
      },
    ];

    const trackMePreview = parseTrackMeRowsFromJson(
      [
        { Interno: '101', 'Demora (min)': 14, 'Km Recorridos': 200 },
        { Interno: '102', 'Demora (min)': 10, 'Km Recorridos': 190 },
      ],
      INITIAL_FLEET_UNITS
    );

    const result = contrastTwoSpreadsheets({
      theoreticalRows: rowsWithExtra,
      trackMePreview,
      fleetUnits: INITIAL_FLEET_UNITS,
      season: 'CICLO_LECTIVO',
    });

    const comp101 = result.summary.comparisons.find((c) => c.unitId === INITIAL_FLEET_UNITS[0].id)!;
    expect(comp101.teoricoHistoricoMin).toBe(50);
    expect(comp101.realMedidoMin).toBe(64);
    expect(comp101.brechaMin).toBeGreaterThan(0);

    const extraComp = result.summary.comparisons.find((c) => c.unitId === 'unit-svc-K._1');
    expect(extraComp).toBeDefined();
    expect(extraComp?.teoricoHistoricoMin).toBe(58);

    const headway = calculateHeadwayRequirements(result.summary, 10);
    expect(headway.sugeridoCochesNecesarios).toBeGreaterThanOrEqual(
      headway.teoricoCochesNecesarios
    );
  });
});

