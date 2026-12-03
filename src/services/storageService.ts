import {
  ActivityLogEntry,
  Employee,
  FleetUnit,
  MechanicalIncident,
  MonthlyRoster,
  ShiftCode,
  StaffRequirement,
  SuggestionRequest,
  ThemeMode,
} from '../types';
import { DEFAULT_STAFF_REQUIREMENTS, getDaysInMonth } from '../data/constants';
import {
  buildDefaultDocumentsForEmployee,
  generateInitialAssignments,
  INITIAL_EMPLOYEES,
  INITIAL_FLEET_UNITS,
  INITIAL_MECHANICAL_INCIDENTS,
  INITIAL_SUGGESTIONS,
} from '../data/seedData';

const STORAGE_KEYS = {
  EMPLOYEES: 'turnosmart_employees_v1',
  ROSTER: 'turnosmart_roster_v1',
  SUGGESTIONS: 'turnosmart_suggestions_v1',
  REQUIREMENTS: 'turnosmart_requirements_v1',
  API_KEY: 'turnosmart_gemini_key_v1',
  GOOGLE_MAPS_KEY: 'turnosmart_gmaps_key_v1',
  CURRENT_USER_ID: 'turnosmart_current_user_id_v1',
  THEME: 'turnosmart_theme_v2',
  TUTORIAL: 'turnosmart_tutorial_v1',
  FLEET_UNITS: 'turnosmart_fleet_units_v1',
  MECHANICAL_INCIDENTS: 'turnosmart_mech_incidents_v1',
  TELEGRAM_BOT_TOKEN: 'turnosmart_telegram_token_v1',
  PRODUCTION_MODE: 'turnosmart_production_mode_v1',
  ACTIVITY_LOG: 'turnosmart_activity_log_v1',
};

export interface TutorialProgress {
  completed: boolean;
  xp: number;
  completedMissions: string[];
}

export const storageService = {
  getTutorialState(): TutorialProgress {
    const fallback: TutorialProgress = {
      completed: false,
      xp: 0,
      completedMissions: [],
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TUTORIAL);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        completed: Boolean(parsed.completed),
        xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
        completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      };
    } catch {
      return fallback;
    }
  },

  saveTutorialState(state: TutorialProgress): void {
    localStorage.setItem(STORAGE_KEYS.TUTORIAL, JSON.stringify(state));
  },

  getTheme(): ThemeMode {
    const raw = localStorage.getItem(STORAGE_KEYS.THEME);
    if (raw === 'light' || raw === 'dark') {
      return raw;
    }
    // Modo Día por defecto al iniciar la aplicación; luego el usuario puede cambiar manualmente a Modo Noche
    return 'light';
  },

  saveTheme(theme: ThemeMode): void {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  },

  getEmployees(): Employee[] {
    const raw = localStorage.getItem(STORAGE_KEYS.EMPLOYEES);
    if (!raw) {
      this.saveEmployees(INITIAL_EMPLOYEES);
      return INITIAL_EMPLOYEES;
    }
    try {
      const parsed: Employee[] = JSON.parse(raw);
      const hydrated = parsed.map((emp) => ({
        ...emp,
        documentacion:
          emp.documentacion && emp.documentacion.length > 0
            ? emp.documentacion
            : buildDefaultDocumentsForEmployee(emp.id, emp.legajo, emp.puesto),
      }));
      return hydrated;
    } catch {
      return INITIAL_EMPLOYEES;
    }
  },

  saveEmployees(employees: Employee[]): void {
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
  },

  getFleetUnits(): FleetUnit[] {
    const raw = localStorage.getItem(STORAGE_KEYS.FLEET_UNITS);
    if (!raw) {
      this.saveFleetUnits(INITIAL_FLEET_UNITS);
      return INITIAL_FLEET_UNITS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_FLEET_UNITS;
    }
  },

  saveFleetUnits(units: FleetUnit[]): void {
    localStorage.setItem(STORAGE_KEYS.FLEET_UNITS, JSON.stringify(units));
  },

  getMechanicalIncidents(): MechanicalIncident[] {
    const raw = localStorage.getItem(STORAGE_KEYS.MECHANICAL_INCIDENTS);
    if (!raw) {
      this.saveMechanicalIncidents(INITIAL_MECHANICAL_INCIDENTS);
      return INITIAL_MECHANICAL_INCIDENTS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_MECHANICAL_INCIDENTS;
    }
  },

  saveMechanicalIncidents(incidents: MechanicalIncident[]): void {
    localStorage.setItem(STORAGE_KEYS.MECHANICAL_INCIDENTS, JSON.stringify(incidents));
  },

  getRosterKey(year: number, month: number): string {
    return `turnosmart_roster_${year}_${month}`;
  },

  getRoster(year: number = 2026, month: number = 11): MonthlyRoster {
    const dynamicKey = this.getRosterKey(year, month);
    let raw = localStorage.getItem(dynamicKey);
    // Compatibilidad hacia atrás si era Noviembre 2026
    if (!raw && year === 2026 && month === 11) {
      raw = localStorage.getItem(STORAGE_KEYS.ROSTER);
    }

    const buildDefaultForMode = (): MonthlyRoster => {
      if (localStorage.getItem(STORAGE_KEYS.PRODUCTION_MODE) === 'true') {
        return {
          id: `roster-${year}-${month}-prod`,
          mes: month,
          anio: year,
          nombre: `Diagrama Operativo Oficial`,
          estado: 'BORRADOR',
          asignaciones: {},
          updatedAt: new Date().toISOString(),
        };
      }
      return generateInitialAssignments(year, month);
    };

    if (!raw) {
      const initial = buildDefaultForMode();
      this.saveRoster(initial);
      return initial;
    }
    try {
      const parsed: MonthlyRoster = JSON.parse(raw);
      if (parsed.anio !== year || parsed.mes !== month) {
        const initial = buildDefaultForMode();
        this.saveRoster(initial);
        return initial;
      }
      return parsed;
    } catch {
      const initial = buildDefaultForMode();
      this.saveRoster(initial);
      return initial;
    }
  },

  saveRoster(roster: MonthlyRoster): void {
    const key = this.getRosterKey(roster.anio, roster.mes);
    localStorage.setItem(key, JSON.stringify(roster));
    if (roster.anio === 2026 && roster.mes === 11) {
      localStorage.setItem(STORAGE_KEYS.ROSTER, JSON.stringify(roster));
    }
  },

  getSuggestions(): SuggestionRequest[] {
    const raw = localStorage.getItem(STORAGE_KEYS.SUGGESTIONS);
    if (!raw) {
      this.saveSuggestions(INITIAL_SUGGESTIONS);
      return INITIAL_SUGGESTIONS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return INITIAL_SUGGESTIONS;
    }
  },

  saveSuggestions(suggestions: SuggestionRequest[]): void {
    localStorage.setItem(STORAGE_KEYS.SUGGESTIONS, JSON.stringify(suggestions));
  },

  getRequirements(): StaffRequirement[] {
    const raw = localStorage.getItem(STORAGE_KEYS.REQUIREMENTS);
    if (!raw) {
      this.saveRequirements(DEFAULT_STAFF_REQUIREMENTS);
      return DEFAULT_STAFF_REQUIREMENTS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return DEFAULT_STAFF_REQUIREMENTS;
    }
  },

  saveRequirements(reqs: StaffRequirement[]): void {
    localStorage.setItem(STORAGE_KEYS.REQUIREMENTS, JSON.stringify(reqs));
  },

  getApiKey(): string {
    return localStorage.getItem(STORAGE_KEYS.API_KEY) || '';
  },

  saveApiKey(key: string): void {
    localStorage.setItem(STORAGE_KEYS.API_KEY, key.trim());
  },

  getGoogleMapsApiKey(): string {
    return localStorage.getItem(STORAGE_KEYS.GOOGLE_MAPS_KEY) || '';
  },

  saveGoogleMapsApiKey(key: string): void {
    localStorage.setItem(STORAGE_KEYS.GOOGLE_MAPS_KEY, key.trim());
  },

  getTelegramBotToken(): string {
    return localStorage.getItem(STORAGE_KEYS.TELEGRAM_BOT_TOKEN) || '';
  },

  saveTelegramBotToken(token: string): void {
    localStorage.setItem(STORAGE_KEYS.TELEGRAM_BOT_TOKEN, token.trim());
  },

  getCurrentUserId(): string {
    return localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID) || INITIAL_EMPLOYEES[0].id;
  },

  saveCurrentUserId(id: string): void {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, id);
  },

  getActivityLog(): ActivityLogEntry[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTIVITY_LOG);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveActivityLog(entries: ActivityLogEntry[]): void {
    localStorage.setItem(STORAGE_KEYS.ACTIVITY_LOG, JSON.stringify(entries.slice(0, 150)));
  },

  /**
   * Devuelve el último turno asignado de cada empleado en el mes inmediatamente anterior
   * (solo si dicho mes ya existe guardado en localStorage, sin inicializarlo artificialmente).
   */
  getPreviousMonthTail(year: number, month: number): Record<string, ShiftCode> {
    if (typeof localStorage === 'undefined') return {};
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const key = this.getRosterKey(prevYear, prevMonth);
    const raw =
      localStorage.getItem(key) ||
      (prevYear === 2026 && prevMonth === 11 ? localStorage.getItem(STORAGE_KEYS.ROSTER) : null);
    if (!raw) return {};

    try {
      const parsed: MonthlyRoster = JSON.parse(raw);
      const lastDay = getDaysInMonth(prevYear, prevMonth);
      const tail: Record<string, ShiftCode> = {};
      Object.entries(parsed.asignaciones || {}).forEach(([empId, daysMap]) => {
        const shift = daysMap?.[lastDay];
        if (shift) {
          tail[empId] = shift;
        }
      });
      return tail;
    } catch {
      return {};
    }
  },

  resetAllData(): void {
    localStorage.removeItem(STORAGE_KEYS.PRODUCTION_MODE);
    localStorage.removeItem(STORAGE_KEYS.EMPLOYEES);
    localStorage.removeItem(STORAGE_KEYS.ROSTER);
    localStorage.removeItem(STORAGE_KEYS.SUGGESTIONS);
    localStorage.removeItem(STORAGE_KEYS.REQUIREMENTS);
    localStorage.removeItem(STORAGE_KEYS.FLEET_UNITS);
    localStorage.removeItem(STORAGE_KEYS.MECHANICAL_INCIDENTS);
    localStorage.removeItem(STORAGE_KEYS.ACTIVITY_LOG);
    // Limpiar claves dinámicas de meses
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('turnosmart_roster_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }
  },

  clearDemoDataForProduction(year: number = 2026, month: number = 11): {
    adminOnlyEmployees: Employee[];
    emptyRoster: MonthlyRoster;
    cleanFleetUnits: FleetUnit[];
  } {
    localStorage.setItem(STORAGE_KEYS.PRODUCTION_MODE, 'true');

    // 1. Limpiar claves dinámicas de meses anteriores
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('turnosmart_roster_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }

    // 2. Conservar únicamente la cuenta de Gerencia (SUPER_ADMIN) sin empleados operativos de prueba
    const adminOnlyEmployees = INITIAL_EMPLOYEES.filter((e) => e.role === 'SUPER_ADMIN');
    this.saveEmployees(adminOnlyEmployees);
    if (adminOnlyEmployees[0]) {
      this.saveCurrentUserId(adminOnlyEmployees[0].id);
    }

    // 3. Crear diagrama mensual en blanco para comenzar de cero
    const emptyRoster: MonthlyRoster = {
      id: `roster-${year}-${month}-prod`,
      mes: month,
      anio: year,
      nombre: `Diagrama Operativo Oficial`,
      estado: 'BORRADOR',
      asignaciones: {},
      updatedAt: new Date().toISOString(),
    };
    this.saveRoster(emptyRoster);

    // 4. Vaciar buzón de solicitudes, bitácora y órdenes de taller de prueba
    this.saveSuggestions([]);
    this.saveMechanicalIncidents([]);
    this.saveActivityLog([]);

    // 5. Desvincular choferes demo de las unidades de flota
    const cleanFleetUnits: FleetUnit[] = INITIAL_FLEET_UNITS.map((u) => ({
      ...u,
      choferTurnoMId: undefined,
      choferTurnoTId: undefined,
      choferTurnoNId: undefined,
      demoraMinutos: 0,
      duracionTransitoRealMin: u.duracionTeoricaMin,
      nivelCongestion: 'FLUIDO',
      estadoUnidad: u.estadoUnidad === 'RESERVA' ? 'RESERVA' : 'EN_SERVICIO',
      tramoActual: `${u.cabeceraRelevo} (Unidad lista para asignar chofer real)`,
    }));
    this.saveFleetUnits(cleanFleetUnits);

    return {
      adminOnlyEmployees,
      emptyRoster,
      cleanFleetUnits,
    };
  },
};

