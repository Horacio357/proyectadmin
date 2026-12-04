import { describe, it, expect } from 'vitest';
import { INITIAL_FLEET_UNITS } from '../../data/seedData';
import { applyTrackMeReportToFleet, parseTrackMeRowsFromJson } from '../trackmeImport';

describe('trackmeImport - Integrador Excel/CSV TrackMe Red Bus', () => {
  it('empareja unidades por Interno o Patente y calcula demoras, congestión y km', () => {
    const rawRows = [
      {
        Interno: '101',
        'Demora (min)': 15,
        'Velocidad (km/h)': 14,
        'Km Recorridos': 210,
        'Adherencia (%)': 79,
        'Tramo / Ubicación': 'Av. Mate de Luna y Mitre',
      },
      {
        Patente: INITIAL_FLEET_UNITS[1].patente,
        Atraso: 3,
        Km: 195,
        Adherencia: 98,
      },
    ];

    const preview = parseTrackMeRowsFromJson(rawRows, INITIAL_FLEET_UNITS);
    expect(preview.matchedRows.length).toBe(2);
    expect(preview.delayedCount).toBe(1);
    expect(preview.matchedRows[0].nivelCongestion).toBe('CONGESTION_CRITICA');
    expect(preview.matchedRows[0].riskRelevo).toBe(true);

    const updated = applyTrackMeReportToFleet(preview, INITIAL_FLEET_UNITS);
    const unit101 = updated.find((u) => u.id === INITIAL_FLEET_UNITS[0].id)!;
    expect(unit101.demoraMinutos).toBe(15);
    expect(unit101.kmRecorridosTrackMe).toBe(210);
    expect(unit101.adherenciaPct).toBe(79);
    expect(unit101.tramoActual).toBe('Av. Mate de Luna y Mitre');
  });
});
