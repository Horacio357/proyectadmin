import { describe, it, expect } from 'vitest';
import { buildExecutiveReportAnalytics } from '../reportAnalytics';
import {
  INITIAL_EMPLOYEES,
  INITIAL_FLEET_UNITS,
  INITIAL_MECHANICAL_INCIDENTS,
  INITIAL_SUGGESTIONS,
  generateInitialAssignments,
} from '../../data/seedData';
import { auditEntireRoster } from '../legalEngine';

describe('reportAnalytics - Métricas de Informes y Gráficas', () => {
  it('consolida métricas de personal, TrackMe, taller y documentación', () => {
    const roster = generateInitialAssignments(2026, 11);
    const auditSummary = auditEntireRoster(INITIAL_EMPLOYEES, roster);
    const unitsWithTrackMe = INITIAL_FLEET_UNITS.map((u, idx) =>
      idx === 0 ? { ...u, kmRecorridosTrackMe: 250, adherenciaPct: 92 } : u
    );

    const analytics = buildExecutiveReportAnalytics({
      employees: INITIAL_EMPLOYEES,
      roster,
      auditSummary,
      fleetUnits: unitsWithTrackMe,
      incidents: INITIAL_MECHANICAL_INCIDENTS,
      suggestions: INITIAL_SUGGESTIONS,
    });

    expect(analytics.totalOperativos).toBeGreaterThan(0);
    expect(analytics.totalHorasMes).toBeGreaterThan(0);
    expect(analytics.fleetStats.totalKmTrackMe).toBe(250);
    expect(analytics.fleetStats.adherenciaPromedioPct).toBe(92);
    expect(analytics.workshopStats.bySystem.length).toBe(5);
  });
});
