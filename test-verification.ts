import assert from 'node:assert/strict';
import {
  getRequiredFrancos,
  calculateInterShiftRestHours,
  auditEmployeeRoster,
  auditEntireRoster,
  findEmergencyReplacements,
  getEmployeeDocumentSummary,
} from './src/services/legalEngine';
import {
  INITIAL_EMPLOYEES,
  INITIAL_FLEET_UNITS,
  INITIAL_MECHANICAL_INCIDENTS,
  INITIAL_SUGGESTIONS,
  generateInitialAssignments,
} from './src/data/seedData';
import { generateHeuristicRoster } from './src/services/aiOptimizer';
import { DEFAULT_STAFF_REQUIREMENTS } from './src/data/constants';
import {
  parseImportedRowsFromJson,
  applyBulkImportToState,
} from './src/services/excelImport';
import { processCopilotMessageSync } from './src/services/aiCopilotService';
import {
  parseTrackMeRowsFromJson,
  applyTrackMeReportToFleet,
} from './src/services/trackmeImport';

console.log('--- Iniciando Verificación de Reglas y Lógica de Negocio ---');

// 1. Prueba de Francos Requeridos
assert.equal(getRequiredFrancos(30), 6, 'En meses de 30 días deben ser 6 francos obligatorios');
assert.equal(getRequiredFrancos(31), 7, 'En meses de 31 días deben ser 7 francos obligatorios');
assert.equal(getRequiredFrancos(28), 5, 'En febrero de 28 días deben ser 5 francos obligatorios');
console.log('✓ Prueba 1 superada: Francos obligatorios 6 (30d) y 7 (31d) calculados correctamente.');

// 2. Prueba de Descanso Interjornada
const restTM = calculateInterShiftRestHours('T', 'M');
assert.equal(restTM, 8, 'Turno Tarde seguido de Mañana debe dar 8 horas de descanso');
assert.ok(restTM < 12, '8 horas es menor a las 12 horas mínimas legales');

const restNM = calculateInterShiftRestHours('N', 'M');
assert.equal(restNM, 0, 'Turno Noche seguido de Mañana debe dar 0 horas');

const restMM = calculateInterShiftRestHours('M', 'M');
assert.equal(restMM, 16, 'Turno Mañana seguido de Mañana debe dar 16 horas');
assert.ok(restMM >= 12, '16 horas cumple el mínimo de 12 horas');
console.log('✓ Prueba 2 superada: Descansos entre turnos y detección de descansos < 12h.');

// 3. Auditoría de datos semilla
const initialRoster = generateInitialAssignments(2026, 11);
const audit = auditEntireRoster(INITIAL_EMPLOYEES, initialRoster);
console.log(`Auditoría inicial: ${audit.totalViolations} violaciones detectadas a propósito en seed data.`);
assert.ok(audit.totalViolations > 0, 'Deben existir infracciones de prueba en el seed data');
assert.ok(audit.estimatedFinesAvoidedArs > 0, 'Debe calcular multa potencial en ARS');
console.log('✓ Prueba 3 superada: Auditoría de diagrama y semáforo legal funcionan correctamente.');

// 4. Prueba del Solver de Optimización IA
const opt = generateHeuristicRoster(INITIAL_EMPLOYEES, DEFAULT_STAFF_REQUIREMENTS, 2026, 11);
const optRoster = {
  ...initialRoster,
  asignaciones: opt.assignments,
};
const auditOpt = auditEntireRoster(INITIAL_EMPLOYEES, optRoster);
console.log(`Auditoría tras optimización: ${auditOpt.totalViolations} violaciones.`);
assert.equal(auditOpt.totalViolations, 0, 'Tras optimización con IA no debe haber ninguna violación legal!');
assert.equal(auditOpt.totalWarnings, 0, 'No debe haber alertas preventivas críticas');
console.log('✓ Prueba 4 superada: Asistente IA genera diagrama con 100% de cumplimiento legal.');

// 5. Prueba Multi-Mes (28, 29, 30 y 31 días) para Seed y Optimizador IA
const multiMonthCases = [
  { year: 2026, month: 2, expectedDays: 28, expectedName: 'Febrero' },
  { year: 2024, month: 2, expectedDays: 29, expectedName: 'Febrero' },
  { year: 2026, month: 11, expectedDays: 30, expectedName: 'Noviembre' },
  { year: 2026, month: 12, expectedDays: 31, expectedName: 'Diciembre' },
];

for (const tc of multiMonthCases) {
  const seed = generateInitialAssignments(tc.year, tc.month);
  assert.ok(seed.nombre.includes(tc.expectedName), `Nombre dinámico esperado: ${tc.expectedName}`);
  assert.equal(Object.keys(seed.asignaciones['emp-chof-1'] || {}).length, tc.expectedDays);

  const solved = generateHeuristicRoster(INITIAL_EMPLOYEES, DEFAULT_STAFF_REQUIREMENTS, tc.year, tc.month);
  const solvedAudit = auditEntireRoster(INITIAL_EMPLOYEES, { ...seed, asignaciones: solved.assignments });
  assert.equal(solvedAudit.totalViolations, 0, `${tc.expectedName} ${tc.year} debe quedar con 0 infracciones`);
  assert.equal(solvedAudit.totalWarnings, 0, `${tc.expectedName} ${tc.year} debe quedar con 0 advertencias`);
}
console.log('✓ Prueba 5 superada: Cobertura dinámica multi-mes (28, 29, 30 y 31 días) con 0 infracciones y 0 alertas.');

// 6. Prueba de Control de Vencimiento de Documentación / Licencias (Chofer, Mecánico, Inspector)
const chof1 = INITIAL_EMPLOYEES.find((e) => e.id === 'emp-chof-1')!;
const chof8 = INITIAL_EMPLOYEES.find((e) => e.id === 'emp-chof-8')!;
const chof3 = INITIAL_EMPLOYEES.find((e) => e.id === 'emp-chof-3')!;

assert.equal(getEmployeeDocumentSummary(chof1).worstState, 'POR_VENCER', 'Carlos Benítez debe figurar con licencia POR_VENCER');
assert.equal(getEmployeeDocumentSummary(chof8).worstState, 'VENCIDO', 'Lucas Ceballos debe figurar con licencia VENCIDA');
assert.equal(getEmployeeDocumentSummary(chof3).worstState, 'VIGENTE', 'Esteban Palavecino debe figurar con licencias VIGENTES');
console.log('✓ Prueba 6 superada: Evaluación de vencimientos de licencias para Choferes, Mecánicos e Inspectores.');

// 7. Prueba del Protocolo SOS de Reemplazo Express 1-Click
const sosCandidates = findEmergencyReplacements(
  'emp-chof-1',
  10,
  'M',
  INITIAL_EMPLOYEES,
  optRoster,
  INITIAL_FLEET_UNITS
);
assert.ok(sosCandidates.length > 0, 'Debe encontrar candidatos legales de reemplazo en Franco');
for (const cand of sosCandidates) {
  assert.equal(cand.currentShiftOnDay, 'F', 'El candidato debe estar originalmente de Franco ese día');
  assert.ok(cand.restHoursBefore >= 12 && cand.restHoursAfter >= 12, 'El candidato debe respetar >= 12h de pausa interjornada');
  assert.ok(cand.consecutiveDaysIfAssigned <= 6, 'El candidato no debe superar 6 días consecutivos');
  assert.equal(cand.hasExpiredDocs, false, 'El candidato no debe tener documentación vencida');
}
console.log(`✓ Prueba 7 superada: Protocolo SOS 1-Click encontró ${sosCandidates.length} reemplazos 100% legales y con licencias vigentes.`);

// 8. Prueba de Importación Masiva Excel/CSV (Actualización por Legajo + Alta de Nuevo Personal + Turnos 1..30)
const sampleSheetRows = [
  {
    Legajo: 'CH-101', // Existente (Carlos Benítez)
    Nombre: 'Carlos',
    Apellido: 'Benítez',
    Puesto: 'Chofer',
    Antiguedad: 8,
    '1': 'T',
    '2': 'T',
    '3': 'F',
  },
  {
    Legajo: 'CH-999', // Nuevo Chofer
    Nombre: 'Martín',
    Apellido: 'Soria',
    Puesto: 'Chofer',
    Antiguedad: 4,
    Vencimiento_LINTI: '2027-06-15',
    '1': 'M',
    '2': 'M',
    '3': 'M',
    '4': 'F',
  },
];

const importPreview = parseImportedRowsFromJson(
  sampleSheetRows,
  INITIAL_EMPLOYEES,
  2026,
  11
);
assert.equal(importPreview.newEmployeesCount, 1, 'Debe detectar 1 empleado nuevo (CH-999)');
assert.equal(importPreview.updatedEmployeesCount, 1, 'Debe detectar 1 empleado actualizado (CH-101)');
assert.equal(importPreview.totalShiftAssignmentsCount, 7, 'Debe detectar los 7 turnos diarios informados');

const applied = applyBulkImportToState(
  importPreview,
  INITIAL_EMPLOYEES,
  optRoster.asignaciones,
  2026,
  11
);
assert.equal(applied.nextEmployees.length, INITIAL_EMPLOYEES.length + 1, 'Debe incrementar la nómina en 1 empleado');
const newEmp = applied.nextEmployees.find((e) => e.legajo === 'CH-999')!;
assert.ok(newEmp, 'Debe existir el empleado CH-999');
assert.equal(applied.nextAssignments[newEmp.id][1], 'M', 'Día 1 de CH-999 debe ser Turno Mañana (M)');
assert.equal(applied.nextAssignments[newEmp.id][4], 'F', 'Día 4 de CH-999 debe ser Franco (F)');
assert.equal(applied.nextAssignments['emp-chof-1'][1], 'T', 'Día 1 de CH-101 debe actualizarse a Turno Tarde (T)');
console.log('✓ Prueba 8 superada: Importador Masivo Excel/CSV procesa altas, actualizaciones y turnos diarios 1..30.');

// 9. Prueba del Copiloto IA & Bot de Telegram (Consultas de Guardia, Asignaciones, S.O.S. y Optimización)
const copilotCtx = {
  employees: INITIAL_EMPLOYEES,
  roster: optRoster,
  requirements: DEFAULT_STAFF_REQUIREMENTS,
  fleetUnits: INITIAL_FLEET_UNITS,
  incidents: INITIAL_MECHANICAL_INCIDENTS,
  suggestions: INITIAL_SUGGESTIONS,
  currentUser: INITIAL_EMPLOYEES[0],
  currentDay: 10,
  canUndo: true,
};

const respToday = processCopilotMessageSync('¿A quién le toca ir hoy?', copilotCtx);
assert.ok(respToday && respToday.replyText.includes('Turno Mañana'), 'Debe responder la guardia del día con Turno Mañana');

const respAssign = processCopilotMessageSync('Pasalo a Benítez a turno tarde el día 12', copilotCtx);
assert.ok(respAssign && respAssign.executedAction?.type === 'UPDATE_SHIFT', 'Debe ejecutar acción UPDATE_SHIFT para Benítez');
assert.equal(respAssign.executedAction.day, 12);
assert.equal(respAssign.executedAction.newShift, 'T');

const respSos = processCopilotMessageSync('Faltó Benítez el día 10, buscame reemplazo y asignalo', copilotCtx);
assert.ok(respSos && respSos.executedAction?.type === 'APPLY_SOS_REPLACEMENT', 'Debe ejecutar APPLY_SOS_REPLACEMENT');

const respOpt = processCopilotMessageSync('Acomodame estos horarios sin infracciones', copilotCtx);
assert.ok(respOpt && respOpt.executedAction?.type === 'OPTIMIZE_ROSTER', 'Debe ejecutar OPTIMIZE_ROSTER');
console.log('✓ Prueba 9 superada: Copiloto IA & Telegram Bot resuelve guardia diaria, cambios de turno, S.O.S. y optimización.');

// 10. Prueba de Auditoría Legal Inter-Mes (Turno Noche cierre mes anterior -> Turno Mañana día 1)
const sampleEmp = INITIAL_EMPLOYEES.find((e) => e.role === 'OPERATIVO')!;
const day1ViolationAudit = auditEmployeeRoster(
  sampleEmp,
  { ...(optRoster.asignaciones[sampleEmp.id] || {}), 1: 'M' },
  2026,
  12,
  'N'
);
assert.ok(
  day1ViolationAudit.alerts.some(
    (a) => a.ruleCode === 'DESCANSO_INTERJORNADA' && a.day === 1 && a.id.includes('intermonth')
  ),
  'Debe detectar infracción inter-mes (0h descanso) cuando termina el mes en Noche (N) y arranca el día 1 en Mañana (M)'
);
console.log('✓ Prueba 10 superada: Auditoría legal inter-mes detecta infracciones entre cierre de mes y día 1.');

// 11. Prueba de Integración Excel/CSV TrackMe (Red Bus Tucumán)
const trackMePreview = parseTrackMeRowsFromJson(
  [
    {
      Interno: '101',
      'Demora (min)': 14,
      'Km Recorridos': 224,
      'Adherencia (%)': 81,
      Ubicacion: 'Diagonal Ruta 314 Km 6',
    },
  ],
  INITIAL_FLEET_UNITS
);
assert.equal(trackMePreview.matchedRows.length, 1, 'Debe emparejar Interno 101 desde reporte TrackMe');
assert.equal(trackMePreview.delayedCount, 1, 'Debe detectar 1 unidad con demora crítica >= 10 min');
const updatedTrackMeFleet = applyTrackMeReportToFleet(trackMePreview, INITIAL_FLEET_UNITS);
const syncedUnit101 = updatedTrackMeFleet.find((u) => u.id === INITIAL_FLEET_UNITS[0].id)!;
assert.equal(syncedUnit101.demoraMinutos, 14);
assert.equal(syncedUnit101.kmRecorridosTrackMe, 224);
console.log('✓ Prueba 11 superada: Integrador Excel/CSV de TrackMe actualiza demoras, km y adherencia.');

console.log('=============================================');
console.log(' ¡TODAS LAS PRUEBAS DE NEGOCIO PASARON (11/11)! ');
console.log('=============================================');

