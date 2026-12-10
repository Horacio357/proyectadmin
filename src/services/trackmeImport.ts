import { FleetUnit, TrafficCongestionLevel } from '../types';

export interface ParsedTrackMeRow {
  unitId: string;
  interno: string;
  patente: string;
  demoraMinutos: number;
  velocidadKmh: number;
  tramoActual: string;
  kmRecorridosTrackMe?: number;
  adherenciaPct?: number;
  lat?: number;
  lng?: number;
  nivelCongestion: TrafficCongestionLevel;
  riskRelevo: boolean;
  sampleCount?: number;
}

export interface TrackMeImportPreview {
  matchedRows: ParsedTrackMeRow[];
  unmatchedIdentifiers: string[];
  delayedCount: number;
  totalRowsRead: number;
  filesProcessedCount?: number;
  sheetsProcessedCount?: number;
}

function normalizeHeader(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeInternoNumber(raw: unknown): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  return digits;
}

function digitsOrRaw(raw: unknown): string {
  const d = normalizeInternoNumber(raw);
  return d || String(raw || '').trim();
}

function normalizePatente(raw: unknown): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function toFiniteNumber(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const cleaned = String(raw).replace(',', '.').replace(/[^\d.-]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

function pickField(
  row: Record<string, unknown>,
  aliases: string[],
  excludeSubstrings: string[] = []
): unknown {
  const keys = Object.keys(row);
  // 1. Coincidencia exacta primero
  for (const alias of aliases) {
    const exactKey = keys.find((k) => {
      const norm = normalizeHeader(k);
      return norm === alias && !excludeSubstrings.some((ex) => norm.includes(ex));
    });
    if (exactKey !== undefined && row[exactKey] !== undefined && row[exactKey] !== '') {
      return row[exactKey];
    }
  }
  // 2. Coincidencia parcial segura
  for (const alias of aliases) {
    const foundKey = keys.find((k) => {
      const norm = normalizeHeader(k);
      return norm.includes(alias) && !excludeSubstrings.some((ex) => norm.includes(ex));
    });
    if (foundKey !== undefined && row[foundKey] !== undefined && row[foundKey] !== '') {
      return row[foundKey];
    }
  }
  return undefined;
}

/**
 * Parsea filas JSON provenientes de un reporte Excel/CSV de TrackMe (Red Bus Tucumán)
 * y las empareja contra las unidades de flota existentes por Interno o Patente.
 */
export function parseTrackMeRowsFromJson(
  rawRows: Record<string, unknown>[],
  existingUnits: FleetUnit[]
): TrackMeImportPreview {
  const matchedRows: ParsedTrackMeRow[] = [];
  const unmatchedIdentifiers: string[] = [];
  const seenUnitIds = new Set<string>();

  for (const row of rawRows) {
    const rawInterno = pickField(row, ['interno', 'coche', 'movil', 'unidad', 'bus']);
    const rawPatente = pickField(row, ['patente', 'dominio', 'placa', 'matricula']);

    const internoDigits = normalizeInternoNumber(rawInterno);
    const patenteNorm = normalizePatente(rawPatente);

    if (!internoDigits && !patenteNorm) continue;

    const matchedUnit = existingUnits.find((u) => {
      const unitDigits = normalizeInternoNumber(u.interno);
      const unitPatente = normalizePatente(u.patente);
      return (
        (internoDigits && unitDigits === internoDigits) ||
        (patenteNorm && unitPatente === patenteNorm)
      );
    });

    if (!matchedUnit) {
      const label = rawInterno ? `Interno #${digitsOrRaw(rawInterno)}` : `Patente ${patenteNorm}`;
      unmatchedIdentifiers.push(String(rawInterno || rawPatente || 'Desconocido'));
      // Permitir igualmente previsualizar/cargar internos reales nuevos de TrackMe
      const syntheticId = `unit-trackme-${internoDigits || patenteNorm}`;
      if (!seenUnitIds.has(syntheticId)) {
        seenUnitIds.add(syntheticId);
        const rawDemora = pickField(row, ['demora', 'atraso', 'desvio', 'retraso', 'delay']);
        const rawVelocidad = pickField(row, ['velocidad', 'vel', 'km/h', 'kmh', 'speed']);
        const rawKm = pickField(
          row,
          ['km recorridos', 'kilometros', 'kilometro', 'odometro', 'recorrido', 'distancia', 'km'],
          ['km/h', 'kmh', 'velocidad']
        );
        const rawAdherencia = pickField(row, ['adherencia', 'cumplimiento', 'puntualidad']);
        const rawTramo = pickField(row, ['tramo', 'ubicacion', 'parada', 'cabecera', 'zona', 'calle']);
        const demoraMinutos = Math.max(0, Math.round(toFiniteNumber(rawDemora) ?? 0));
        const velocidadKmh = Math.max(0, Math.round(toFiniteNumber(rawVelocidad) ?? 25));
        const kmRecorridosTrackMe = toFiniteNumber(rawKm);
        const adherenciaNum = toFiniteNumber(rawAdherencia);
        const adherenciaPct =
          adherenciaNum !== undefined
            ? Math.min(100, Math.max(0, Math.round(adherenciaNum)))
            : undefined;
        matchedRows.push({
          unitId: syntheticId,
          interno: label,
          patente: rawPatente ? String(rawPatente).trim() : 'S/D',
          demoraMinutos,
          velocidadKmh,
          tramoActual: rawTramo ? String(rawTramo).trim() : 'Corredor TrackMe',
          kmRecorridosTrackMe,
          adherenciaPct,
          nivelCongestion:
            demoraMinutos >= 12
              ? 'CONGESTION_CRITICA'
              : demoraMinutos >= 5
              ? 'MODERADO'
              : 'FLUIDO',
          riskRelevo: demoraMinutos >= 10,
        });
      }
      continue;
    }

    if (seenUnitIds.has(matchedUnit.id)) continue;
    seenUnitIds.add(matchedUnit.id);

    const rawDemora = pickField(row, ['demora', 'atraso', 'desvio', 'retraso', 'delay']);
    const rawVelocidad = pickField(row, ['velocidad', 'vel', 'km/h', 'kmh', 'speed']);
    const rawKm = pickField(
      row,
      ['km recorridos', 'kilometros', 'kilometro', 'odometro', 'recorrido', 'distancia', 'km'],
      ['km/h', 'kmh', 'velocidad']
    );
    const rawAdherencia = pickField(row, ['adherencia', 'cumplimiento', 'puntualidad']);
    const rawTramo = pickField(row, ['tramo', 'ubicacion', 'parada', 'cabecera', 'zona', 'calle']);
    const rawLat = pickField(row, ['latitud', 'lat']);
    const rawLng = pickField(row, ['longitud', 'lng', 'lon']);

    const demoraMinutos = Math.max(0, Math.round(toFiniteNumber(rawDemora) ?? 0));
    const velocidadKmh = Math.max(
      0,
      Math.round(toFiniteNumber(rawVelocidad) ?? matchedUnit.velocidadKmh)
    );
    const kmRecorridosTrackMe = toFiniteNumber(rawKm);
    const adherenciaNum = toFiniteNumber(rawAdherencia);
    const adherenciaPct =
      adherenciaNum !== undefined ? Math.min(100, Math.max(0, Math.round(adherenciaNum))) : undefined;
    const lat = toFiniteNumber(rawLat);
    const lng = toFiniteNumber(rawLng);
    const tramoActual = rawTramo ? String(rawTramo).trim() : matchedUnit.tramoActual;

    let nivelCongestion: TrafficCongestionLevel = 'FLUIDO';
    if (demoraMinutos >= 12) {
      nivelCongestion = 'CONGESTION_CRITICA';
    } else if (demoraMinutos >= 5) {
      nivelCongestion = 'MODERADO';
    }

    matchedRows.push({
      unitId: matchedUnit.id,
      interno: matchedUnit.interno,
      patente: matchedUnit.patente,
      demoraMinutos,
      velocidadKmh,
      tramoActual,
      kmRecorridosTrackMe,
      adherenciaPct,
      lat,
      lng,
      nivelCongestion,
      riskRelevo: demoraMinutos >= 10,
    });
  }

  return {
    matchedRows,
    unmatchedIdentifiers,
    delayedCount: matchedRows.filter((r) => r.riskRelevo).length,
    totalRowsRead: rawRows.length,
  };
}

/**
 * Aplica los datos parseados de TrackMe sobre la flota actual sin sobrescribir unidades en taller o reserva.
 */
export function applyTrackMeReportToFleet(
  preview: TrackMeImportPreview,
  existingUnits: FleetUnit[]
): FleetUnit[] {
  const byId = new Map<string, ParsedTrackMeRow>();
  preview.matchedRows.forEach((r) => byId.set(r.unitId, r));
  const nowLabel = new Date().toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return existingUnits.map((unit) => {
    const update = byId.get(unit.id);
    if (!update) return unit;

    const nextEstado =
      unit.estadoUnidad === 'EN_TALLER' || unit.estadoUnidad === 'RESERVA'
        ? unit.estadoUnidad
        : update.demoraMinutos >= 10
        ? 'CON_DEMORA'
        : 'EN_SERVICIO';

    return {
      ...unit,
      demoraMinutos: update.demoraMinutos,
      duracionTransitoRealMin: unit.duracionTeoricaMin + update.demoraMinutos,
      velocidadKmh: update.velocidadKmh,
      tramoActual: update.tramoActual,
      nivelCongestion: update.nivelCongestion,
      estadoUnidad: nextEstado,
      lat: update.lat ?? unit.lat,
      lng: update.lng ?? unit.lng,
      kmRecorridosTrackMe: update.kmRecorridosTrackMe ?? unit.kmRecorridosTrackMe,
      adherenciaPct: update.adherenciaPct ?? unit.adherenciaPct,
      ultimaActualizacion: `TrackMe ${nowLabel}`,
      ultimaSincTrackMe: nowLabel,
    };
  });
}

/**
 * Lee un archivo Excel/CSV escaneando todas las hojas y las primeras 25 filas
 * para detectar automáticamente en qué fila comienzan las cabeceras reales.
 */
export async function extractExcelRowsWithAutoHeader(
  file: File,
  headerKeywords: string[],
  readAllSheets = false
): Promise<Record<string, unknown>[]> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  if (!workbook.SheetNames.length) return [];

  const allObjects: Record<string, unknown>[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
    });
    if (!matrix.length) continue;

    // Buscar la primera fila (entre 0 y 25) que contenga al menos 2 coincidencias o una clave principal
    let headerRowIdx = -1;
    const scanLimit = Math.min(matrix.length, 25);
    for (let r = 0; r < scanLimit; r++) {
      const rowCells = (matrix[r] || []).map((c) => normalizeHeader(String(c || '')));
      const hits = rowCells.filter(
        (cell) => cell && headerKeywords.some((kw) => cell === kw || cell.includes(kw))
      ).length;
      if (
        hits >= 2 ||
        (hits >= 1 && rowCells.some((c) => c.includes('interno') || c.includes('patente')))
      ) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx === -1) {
      // Fallback estándar a fila 0
      const fallbackRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });
      if (fallbackRows.length > 0) {
        if (!readAllSheets) return fallbackRows;
        allObjects.push(...fallbackRows);
      }
      continue;
    }

    const headers = (matrix[headerRowIdx] || []).map((h, idx) => {
      const clean = String(h || '').trim();
      return clean || `Col_${idx + 1}`;
    });

    const objects: Record<string, unknown>[] = [];
    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const rawRow = matrix[r] || [];
      const hasAnyValue = rawRow.some((cell) => cell !== '' && cell !== null && cell !== undefined);
      if (!hasAnyValue) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = rawRow[idx] ?? '';
      });
      objects.push(obj);
    }

    if (objects.length > 0) {
      if (!readAllSheets) return objects;
      allObjects.push(...objects);
    }
  }

  return allObjects;
}

/**
 * Promedia múltiples mediciones de TrackMe por unidad (de varias hojas o varios archivos diarios)
 * para obtener una demora y velocidad promedio realistas.
 */
export function aggregateTrackMePreviews(
  previews: TrackMeImportPreview[]
): TrackMeImportPreview {
  const byUnit = new Map<string, ParsedTrackMeRow[]>();
  const unmatchedSet = new Set<string>();
  let totalRowsRead = 0;
  let totalSheets = 0;

  for (const p of previews) {
    totalRowsRead += p.totalRowsRead;
    totalSheets += p.sheetsProcessedCount ?? 1;
    p.unmatchedIdentifiers.forEach((id) => unmatchedSet.add(id));
    for (const row of p.matchedRows) {
      const list = byUnit.get(row.unitId) ?? [];
      list.push(row);
      byUnit.set(row.unitId, list);
    }
  }

  const matchedRows: ParsedTrackMeRow[] = [];
  for (const [, samples] of byUnit.entries()) {
    const count = samples.length;
    const first = samples[0];
    const last = samples[count - 1];

    const avgDelay = Math.round(
      samples.reduce((acc, s) => acc + s.demoraMinutos, 0) / count
    );
    const avgSpeed = Math.round(
      samples.reduce((acc, s) => acc + s.velocidadKmh, 0) / count
    );

    const kmSamples = samples
      .map((s) => s.kmRecorridosTrackMe)
      .filter((v): v is number => v !== undefined);
    const avgKm =
      kmSamples.length > 0
        ? Math.round((kmSamples.reduce((a, b) => a + b, 0) / kmSamples.length) * 10) / 10
        : undefined;

    const adhSamples = samples
      .map((s) => s.adherenciaPct)
      .filter((v): v is number => v !== undefined);
    const avgAdh =
      adhSamples.length > 0
        ? Math.round(adhSamples.reduce((a, b) => a + b, 0) / adhSamples.length)
        : undefined;

    const totalSamples = samples.reduce((acc, s) => acc + (s.sampleCount ?? 1), 0);

    let nivelCongestion: TrafficCongestionLevel = 'FLUIDO';
    if (avgDelay >= 12) nivelCongestion = 'CONGESTION_CRITICA';
    else if (avgDelay >= 5) nivelCongestion = 'MODERADO';

    matchedRows.push({
      unitId: first.unitId,
      interno: first.interno,
      patente: first.patente,
      demoraMinutos: avgDelay,
      velocidadKmh: avgSpeed,
      tramoActual:
        totalSamples > 1
          ? `Promedio ${totalSamples} muestras (${last.tramoActual})`
          : last.tramoActual,
      kmRecorridosTrackMe: avgKm,
      adherenciaPct: avgAdh,
      lat: last.lat,
      lng: last.lng,
      nivelCongestion,
      riskRelevo: avgDelay >= 10,
      sampleCount: totalSamples,
    });
  }

  return {
    matchedRows,
    unmatchedIdentifiers: Array.from(unmatchedSet),
    delayedCount: matchedRows.filter((r) => r.riskRelevo).length,
    totalRowsRead,
    filesProcessedCount: previews.length,
    sheetsProcessedCount: totalSheets,
  };
}

const TRACKME_HEADER_KEYWORDS = [
  'interno',
  'coche',
  'movil',
  'unidad',
  'patente',
  'dominio',
  'demora',
  'atraso',
  'velocidad',
  'km',
  'adherencia',
];

/**
 * Lee un archivo Excel (.xlsx, .xls) o CSV exportado desde TrackMe usando SheetJS bajo demanda.
 * Si el archivo contiene múltiples hojas diarias, promedia automáticamente todas las hojas válidas.
 */
export async function parseTrackMeExcelFile(
  file: File,
  existingUnits: FleetUnit[]
): Promise<TrackMeImportPreview> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetCount = Math.max(workbook.SheetNames.length, 1);

  const rows = await extractExcelRowsWithAutoHeader(file, TRACKME_HEADER_KEYWORDS, true);
  const rawPreview = parseTrackMeRowsFromJson(rows, existingUnits);
  const aggregated = aggregateTrackMePreviews([
    { ...rawPreview, sheetsProcessedCount: sheetCount },
  ]);
  return {
    ...aggregated,
    filesProcessedCount: 1,
    sheetsProcessedCount: sheetCount,
  };
}

/**
 * Lee y promedia múltiples archivos diarios de TrackMe (.xlsx / .csv) seleccionados en lote.
 */
export async function parseTrackMeMultipleFiles(
  files: File[],
  existingUnits: FleetUnit[]
): Promise<TrackMeImportPreview> {
  const previews: TrackMeImportPreview[] = [];
  for (const file of files) {
    const p = await parseTrackMeExcelFile(file, existingUnits);
    previews.push(p);
  }
  return aggregateTrackMePreviews(previews);
}

/**
 * Descarga una plantilla modelo (.xlsx) compatible con reportes de TrackMe.
 */
export async function downloadTrackMeTemplateExcel(fleetUnits: FleetUnit[]): Promise<void> {
  const XLSX = await import('xlsx');
  const rows = fleetUnits.slice(0, 8).map((u, idx) => ({
    Interno: u.interno.replace(/[^\d]/g, '') || `${101 + idx}`,
    Patente: u.patente,
    Linea: u.linea,
    'Demora (min)': idx === 1 ? 14 : idx === 3 ? 6 : 2,
    'Velocidad (km/h)': idx === 1 ? 16 : 32,
    'Km Recorridos': 185 + idx * 14,
    'Adherencia (%)': idx === 1 ? 78 : 96,
    'Tramo / Ubicación': u.tramoActual,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Reporte TrackMe');
  XLSX.writeFile(wb, 'Plantilla_Reporte_TrackMe_TurnoSmart.xlsx');
}
