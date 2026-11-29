import { Employee, JobPosition, MonthlyAssignments, ShiftCode } from '../types';
import { getDaysInMonth } from '../data/constants';
import { buildDefaultDocumentsForEmployee } from '../data/seedData';

export interface ParsedEmployeeImportRow {
  legajo: string;
  nombre: string;
  apellido: string;
  puesto: JobPosition;
  preferenciaTurno: 'M' | 'T' | 'N' | 'ROTATIVO';
  telefono: string;
  email: string;
  antiguedadAnios: number;
  dailyShifts: Record<number, ShiftCode>;
  isExisting: boolean;
  existingId?: string;
}

export interface BulkImportPreviewResult {
  rows: ParsedEmployeeImportRow[];
  newEmployeesCount: number;
  updatedEmployeesCount: number;
  totalShiftAssignmentsCount: number;
  detectedMode: 'STAFF_ONLY' | 'STAFF_AND_ROSTER';
  warnings: string[];
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizeShiftCodeValue(rawVal: unknown): ShiftCode | null {
  if (rawVal === undefined || rawVal === null) return null;
  const val = String(rawVal)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

  if (!val) return null;
  if (val === 'M' || val.startsWith('MAN') || val === 'TM') return 'M';
  if (val === 'T' || val.startsWith('TAR') || val === 'TT') return 'T';
  if (val === 'N' || val.startsWith('NOC') || val === 'TN') return 'N';
  if (val === 'F' || val.startsWith('FRA') || val.startsWith('DES') || val.startsWith('LIB')) {
    return 'F';
  }
  if (val === 'V' || val.startsWith('VAC')) return 'V';
  if (val === 'L' || val.startsWith('LIC') || val.startsWith('AUS')) return 'L';
  return null;
}

function normalizeJobPositionValue(rawVal: unknown): JobPosition {
  const val = String(rawVal || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

  if (val.includes('MEC') || val.includes('TAL')) return 'MECANICO';
  if (val.includes('INSP') || val.includes('CTRL') || val.includes('CONTROL')) return 'INSPECTOR';
  return 'CHOFER';
}

function normalizeShiftPreferenceValue(rawVal: unknown): 'M' | 'T' | 'N' | 'ROTATIVO' {
  const val = String(rawVal || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

  if (val === 'M' || val.startsWith('MAN')) return 'M';
  if (val === 'T' || val.startsWith('TAR')) return 'T';
  if (val === 'N' || val.startsWith('NOC')) return 'N';
  if (val.startsWith('ROT')) return 'ROTATIVO';
  return 'M';
}

function sanitizeEmailSlug(val: string): string {
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

/**
 * Extrae el número de día (1..31) si una cabecera de columna representa un día del mes
 * Ejemplos soportados: "1", "01", "Día 1", "Dia 15", "Lun 1", "Sáb 14", "D12"
 */
function extractDayNumberFromHeader(rawKey: string, maxDays: number): number | null {
  const clean = normalizeHeaderKey(rawKey);
  if (
    clean.includes('legajo') ||
    clean.includes('nombre') ||
    clean.includes('apellido') ||
    clean.includes('puesto') ||
    clean.includes('rol') ||
    clean.includes('preferencia') ||
    clean.includes('telefono') ||
    clean.includes('celular') ||
    clean.includes('email') ||
    clean.includes('correo') ||
    clean.includes('antiguedad') ||
    clean.includes('franco') ||
    clean.includes('hora') ||
    clean.includes('estado')
  ) {
    return null;
  }

  // Coincidencia exacta "1".."31" o "dia 1" o "lun 1"
  const match = clean.match(/^(?:dia\s*|d\s*|[a-z]{3}\s+)?(\d{1,2})$/);
  if (!match) return null;
  const num = Number(match[1]);
  if (num >= 1 && num <= maxDays) return num;
  return null;
}

/**
 * Procesa un arreglo de objetos JSON provenientes de una hoja de Excel o CSV
 * y construye la vista previa validada para importar empleados y/o turnos.
 */
export function parseImportedRowsFromJson(
  rawRows: Record<string, unknown>[],
  existingEmployees: Employee[],
  year: number,
  month: number
): BulkImportPreviewResult {
  const daysInMonth = getDaysInMonth(year, month);
  const warnings: string[] = [];
  const parsedRows: ParsedEmployeeImportRow[] = [];

  // Mapa rápido por legajo existente
  const existingByLegajo: Record<string, Employee> = {};
  existingEmployees.forEach((emp) => {
    existingByLegajo[emp.legajo.toUpperCase().trim()] = emp;
  });

  let totalShiftAssignmentsCount = 0;

  rawRows.forEach((rowObj, idx) => {
    const keys = Object.keys(rowObj);
    if (keys.length === 0) return;

    let rawLegajo = '';
    let rawNombre = '';
    let rawApellido = '';
    let rawNombreCompleto = '';
    let rawPuesto = '';
    let rawPreferencia = '';
    let rawTelefono = '';
    let rawEmail = '';
    let rawAntiguedad = '';

    const dailyShifts: Record<number, ShiftCode> = {};

    for (const k of keys) {
      const normK = normalizeHeaderKey(k);
      const cellVal = rowObj[k];

      // 1. Verificar si la columna es un día del mes (1..31)
      const dayNum = extractDayNumberFromHeader(k, daysInMonth);
      if (dayNum !== null) {
        const shiftCode = normalizeShiftCodeValue(cellVal);
        if (shiftCode) {
          dailyShifts[dayNum] = shiftCode;
          totalShiftAssignmentsCount++;
        }
        continue;
      }

      // 2. Columnas de datos maestros de personal
      if (normK.includes('legajo') || normK === 'id' || normK === 'codigo') {
        rawLegajo = String(cellVal ?? '').trim();
      } else if (normK === 'nombre' || normK === 'nombres') {
        rawNombre = String(cellVal ?? '').trim();
      } else if (normK === 'apellido' || normK === 'apellidos') {
        rawApellido = String(cellVal ?? '').trim();
      } else if (
        normK.includes('empleado') ||
        normK.includes('personal') ||
        normK.includes('trabajador') ||
        normK.includes('nombre y apellido') ||
        normK.includes('apellido y nombre')
      ) {
        rawNombreCompleto = String(cellVal ?? '').trim();
      } else if (normK.includes('puesto') || normK.includes('cargo') || normK.includes('rol') || normK.includes('categoria')) {
        rawPuesto = String(cellVal ?? '').trim();
      } else if (normK.includes('preferencia') || normK.includes('turno fijo') || normK === 'turno') {
        rawPreferencia = String(cellVal ?? '').trim();
      } else if (normK.includes('tel') || normK.includes('cel') || normK.includes('whatsapp')) {
        rawTelefono = String(cellVal ?? '').trim();
      } else if (normK.includes('mail') || normK.includes('correo')) {
        rawEmail = String(cellVal ?? '').trim();
      } else if (normK.includes('antiguedad') || normK.includes('anios') || normK.includes('anos')) {
        rawAntiguedad = String(cellVal ?? '').trim();
      }
    }

    // Separar nombre completo si vino en una sola columna (como en el Excel exportado por TurnoSmart)
    if ((!rawNombre || !rawApellido) && rawNombreCompleto) {
      if (rawNombreCompleto.includes(',')) {
        const parts = rawNombreCompleto.split(',');
        rawApellido = parts[0].trim();
        rawNombre = parts.slice(1).join(' ').trim();
      } else {
        const parts = rawNombreCompleto.split(/\s+/);
        if (parts.length === 1) {
          rawNombre = parts[0];
          rawApellido = 'Operativo';
        } else {
          rawApellido = parts[parts.length - 1];
          rawNombre = parts.slice(0, -1).join(' ');
        }
      }
    }

    // Ignorar filas de totales o vacías
    const upperNameCheck = `${rawLegajo} ${rawNombre} ${rawApellido}`.toUpperCase();
    if (
      upperNameCheck.includes('DOTACION') ||
      upperNameCheck.includes('TOTAL') ||
      (!rawLegajo && !rawNombre && !rawApellido)
    ) {
      return;
    }

    const puesto = normalizeJobPositionValue(rawPuesto);
    const prefix = puesto === 'MECANICO' ? 'MEC' : puesto === 'INSPECTOR' ? 'INS' : 'CH';
    const finalLegajo = (rawLegajo || `${prefix}-${200 + idx + 1}`).toUpperCase().trim();
    const existingEmp = existingByLegajo[finalLegajo];

    const finalNombre = rawNombre || existingEmp?.nombre || `Operador ${idx + 1}`;
    const finalApellido = rawApellido || existingEmp?.apellido || 'Transporte';
    const preferenciaTurno = rawPreferencia
      ? normalizeShiftPreferenceValue(rawPreferencia)
      : existingEmp?.preferenciaTurno || 'M';
    const telefono = rawTelefono || existingEmp?.telefono || '381-455-1234';
    const email =
      rawEmail ||
      existingEmp?.email ||
      `${sanitizeEmailSlug(finalNombre)}.${sanitizeEmailSlug(finalApellido)}@transporte-tucuman.com.ar`;
    const parsedAntig = Number.parseInt(rawAntiguedad, 10);
    const antiguedadAnios = !Number.isNaN(parsedAntig)
      ? Math.max(0, parsedAntig)
      : existingEmp?.antiguedadAnios ?? 1;

    parsedRows.push({
      legajo: finalLegajo,
      nombre: finalNombre,
      apellido: finalApellido,
      puesto: rawPuesto ? puesto : existingEmp?.puesto || 'CHOFER',
      preferenciaTurno,
      telefono,
      email,
      antiguedadAnios,
      dailyShifts,
      isExisting: Boolean(existingEmp),
      existingId: existingEmp?.id,
    });
  });

  if (parsedRows.length === 0) {
    warnings.push(
      'No se detectaron filas de personal válidas. Asegúrate de incluir columnas como "Legajo", "Nombre", "Apellido", "Puesto" o días "1".."30".'
    );
  }

  const newEmployeesCount = parsedRows.filter((r) => !r.isExisting).length;
  const updatedEmployeesCount = parsedRows.filter((r) => r.isExisting).length;

  return {
    rows: parsedRows,
    newEmployeesCount,
    updatedEmployeesCount,
    totalShiftAssignmentsCount,
    detectedMode: totalShiftAssignmentsCount > 0 ? 'STAFF_AND_ROSTER' : 'STAFF_ONLY',
    warnings,
  };
}

/**
 * Lee un archivo File (.xlsx, .xls o .csv) desde el navegador utilizando SheetJS
 */
export async function parseExcelOrCsvFile(
  file: File,
  existingEmployees: Employee[],
  year: number,
  month: number
): Promise<BulkImportPreviewResult> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
  });

  return parseImportedRowsFromJson(rawRows, existingEmployees, year, month);
}

/**
 * Aplica el resultado de la importación masiva sobre la lista de empleados y las asignaciones del mes
 */
export function applyBulkImportToState(
  preview: BulkImportPreviewResult,
  existingEmployees: Employee[],
  existingAssignments: MonthlyAssignments,
  year: number,
  month: number
): {
  nextEmployees: Employee[];
  nextAssignments: MonthlyAssignments;
} {
  const daysInMonth = getDaysInMonth(year, month);
  const nextEmployees = [...existingEmployees];
  const nextAssignments: MonthlyAssignments = { ...existingAssignments };

  preview.rows.forEach((row, idx) => {
    let targetEmpId = row.existingId;

    if (row.isExisting && targetEmpId) {
      // Actualizar empleado existente
      const empIndex = nextEmployees.findIndex((e) => e.id === targetEmpId);
      if (empIndex !== -1) {
        nextEmployees[empIndex] = {
          ...nextEmployees[empIndex],
          nombre: row.nombre,
          apellido: row.apellido,
          puesto: row.puesto,
          preferenciaTurno: row.preferenciaTurno,
          telefono: row.telefono,
          email: row.email,
          antiguedadAnios: row.antiguedadAnios,
          activo: true,
          estadoPerfil: 'APROBADO',
        };
      }
    } else {
      // Crear nuevo empleado aprobado
      targetEmpId = `emp-imp-${Date.now()}-${idx}`;
      const newEmp: Employee = {
        id: targetEmpId,
        legajo: row.legajo,
        nombre: row.nombre,
        apellido: row.apellido,
        email: row.email,
        role: 'OPERATIVO',
        puesto: row.puesto,
        preferenciaTurno: row.preferenciaTurno,
        activo: true,
        estadoPerfil: 'APROBADO',
        telefono: row.telefono,
        antiguedadAnios: row.antiguedadAnios,
        documentacion: buildDefaultDocumentsForEmployee(targetEmpId, row.legajo, row.puesto),
      };
      nextEmployees.push(newEmp);
    }

    if (!targetEmpId) return;

    // Construir o actualizar turnos del mes
    const currentEmpShifts: Record<number, ShiftCode> = {
      ...(nextAssignments[targetEmpId] || {}),
    };

    const hasImportedShifts = Object.keys(row.dailyShifts).length > 0;
    if (hasImportedShifts) {
      for (let d = 1; d <= daysInMonth; d++) {
        if (row.dailyShifts[d]) {
          currentEmpShifts[d] = row.dailyShifts[d];
        } else if (!currentEmpShifts[d]) {
          currentEmpShifts[d] = d % 6 === 0 ? 'F' : row.preferenciaTurno === 'ROTATIVO' ? 'M' : row.preferenciaTurno;
        }
      }
    } else if (Object.keys(currentEmpShifts).length === 0) {
      // Si es empleado nuevo sin columnas de días, inicializar esquema base 6x1
      for (let d = 1; d <= daysInMonth; d++) {
        if ((d + idx) % 6 === 0) {
          currentEmpShifts[d] = 'F';
        } else {
          currentEmpShifts[d] = row.preferenciaTurno === 'ROTATIVO' ? 'M' : row.preferenciaTurno;
        }
      }
    }

    nextAssignments[targetEmpId] = currentEmpShifts;
  });

  return {
    nextEmployees,
    nextAssignments,
  };
}

/**
 * Descarga una plantilla modelo (.xlsx) con ejemplos listos para que el Super Administrador
 * complete nómina de personal y/o turnos diarios del mes.
 */
export async function downloadBulkImportTemplate(year: number = 2026, month: number = 11): Promise<void> {
  const XLSX = await import('xlsx');
  const daysInMonth = getDaysInMonth(year, month);

  const sampleRow1: Record<string, string | number> = {
    Legajo: 'CH-120',
    Nombre: 'Santiago',
    Apellido: 'Carrizo',
    Puesto: 'CHOFER',
    Preferencia: 'M',
    Telefono: '381-590-1122',
    Antiguedad: 4,
  };
  const sampleRow2: Record<string, string | number> = {
    Legajo: 'MEC-210',
    Nombre: 'Darío',
    Apellido: 'Romero',
    Puesto: 'MECANICO',
    Preferencia: 'T',
    Telefono: '381-590-3344',
    Antiguedad: 6,
  };

  for (let d = 1; d <= daysInMonth; d++) {
    sampleRow1[`${d}`] = d % 6 === 0 ? 'F' : 'M';
    sampleRow2[`${d}`] = (d + 2) % 6 === 0 ? 'F' : 'T';
  }

  const ws = XLSX.utils.json_to_sheet([sampleRow1, sampleRow2]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Plantilla_Importacion');
  XLSX.writeFile(wb, `Plantilla_Importacion_TurnoSmart_${year}_${month}.xlsx`);
}
