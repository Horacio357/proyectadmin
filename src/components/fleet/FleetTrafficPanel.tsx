import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bus,
  Navigation,
  AlertTriangle,
  Wrench,
  Clock,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Key,
  CloudRain,
  Sun,
  Zap,
  ArrowRight,
  MapPin,
  Plus,
  X,
  FileSpreadsheet,
  FileText,
  FileDown,
  Calendar,
  ArrowLeftRight,
} from 'lucide-react';
import {
  Employee,
  FleetUnit,
  IncidentPriority,
  MechanicalIncident,
  MechanicalSystemType,
} from '../../types';
import { TrackMeImportModal } from './TrackMeImportModal';
import { DualScheduleContrastModal } from './DualScheduleContrastModal';
import {
  calculateHeadwayRequirements,
  compareHistoricalVsRealSchedules,
  detectSeasonalPeriodFromMonth,
  recalibrateFleetTheoreticalTimes,
  SEASON_CONFIG,
  SeasonalPeriod,
} from '../../services/seasonalScheduleEngine';
import {
  exportSeasonalContrastToExcel,
  exportSeasonalContrastToPdf,
} from '../../services/contrastExport';
import {
  accumulateSeasonalProfile,
  applySeasonalProfileToFleet,
  loadSeasonalProfiles,
  SeasonalProfileMap,
} from '../../services/seasonalProfileStore';

interface FleetTrafficPanelProps {
  fleetUnits: FleetUnit[];
  incidents: MechanicalIncident[];
  employees: Employee[];
  googleMapsApiKey: string;
  onUpdateFleetUnits: (units: FleetUnit[]) => void;
  onDispatchReserveUnit: (delayedUnitId: string, reserveUnitId: string) => void;
  onCreateIncident: (incident: MechanicalIncident) => void;
  onUpdateIncidentStatus: (
    incidentId: string,
    newStatus: 'ABIERTA' | 'EN_REPARACION' | 'RESUELTA',
    mecanicoId?: string,
    notas?: string
  ) => void;
  onOpenApiKeyModal: () => void;
}

type TrafficScenario = 'NORMAL' | 'PICO_MANANA' | 'MEDIODIA_ESCOLAR' | 'TORMENTA_LLUVIA';

const CORRIDOR_ORIGIN = { lat: -26.7314, lng: -65.2592 }; // Cabecera Tafí Viejo
const CORRIDOR_DESTINATION = { lat: -26.8358, lng: -65.1955 }; // Terminal San Miguel de Tucumán
const CORRIDOR_CENTER = { lat: -26.7835, lng: -65.228 };

const SYSTEM_LABELS: Record<MechanicalSystemType, string> = {
  FRENOS_NEUMATICA: 'Frenos & Neumática',
  MOTOR_TEMPERATURA: 'Motor & Temperatura',
  PUERTAS_ACCESO: 'Puertas & Enclavamiento',
  TREN_DELANTERO_NEUMATICOS: 'Tren Delantero & Neumáticos',
  ELECTRICO_AIRE: 'Sistema Eléctrico & Aire Acond.',
};

/**
 * Componente hijo dentro de <GoogleMap> que utiliza `useMapsLibrary('routes')`
 * (`Route.computeRoutes`) siguiendo el mandato Zero-Legacy de Google Maps Platform
 * (https://developers.google.com/maps/documentation/javascript/routes/compute-routes?utm_campaign=gmp_git_agentskills_v1)
 */
const CorridorRouteLayer: React.FC<{
  onRouteCalculated: (durationMinutes: number, distanceKm: number) => void;
}> = ({ onRouteCalculated }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!routesLib || !map) return;

    // Limpiar polilíneas previas
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const routeClass = (routesLib as unknown as { Route?: { computeRoutes?: (req: unknown) => Promise<{ routes?: any[] }> } }).Route;
    if (!routeClass || typeof routeClass.computeRoutes !== 'function') return;

    const request = {
      origin: CORRIDOR_ORIGIN,
      destination: CORRIDOR_DESTINATION,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    routeClass
      .computeRoutes(request)
      .then((res) => {
        if (!res?.routes || res.routes.length === 0) return;
        const primaryRoute = res.routes[0];

        if (typeof primaryRoute.createPolylines === 'function') {
          const newPolylines: google.maps.Polyline[] = primaryRoute.createPolylines();
          newPolylines.forEach((poly) => {
            poly.setOptions({
              strokeColor: '#0284c7',
              strokeWeight: 5,
              strokeOpacity: 0.85,
            });
            poly.setMap(map);
          });
          polylinesRef.current = newPolylines;
        }

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const durationMinutes = primaryRoute.durationMillis
          ? Math.round(primaryRoute.durationMillis / 60000)
          : 52;
        const distanceKm = primaryRoute.distanceMeters
          ? Number((primaryRoute.distanceMeters / 1000).toFixed(1))
          : 17.4;

        onRouteCalculated(durationMinutes, distanceKm);
      })
      .catch((err) => {
        console.warn('Google Maps Routes API fallback a telemetría local:', err);
      });

    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [routesLib, map, onRouteCalculated]);

  return null;
};

export const FleetTrafficPanel: React.FC<FleetTrafficPanelProps> = ({
  fleetUnits,
  incidents,
  employees,
  googleMapsApiKey,
  onUpdateFleetUnits,
  onDispatchReserveUnit,
  onCreateIncident,
  onUpdateIncidentStatus,
  onOpenApiKeyModal,
}) => {
  const [selectedScenario, setSelectedScenario] = useState<TrafficScenario>('MEDIODIA_ESCOLAR');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [liveRouteStats, setLiveRouteStats] = useState<{ durationMin: number; distanceKm: number }>({
    durationMin: 56,
    distanceKm: 17.4,
  });
  const [isRecalculating, setIsRecalculating] = useState(false);

  // Modal de reporte de falla mecánica y Modal de importación TrackMe
  const [showReportModal, setShowReportModal] = useState(false);
  const [showTrackMeModal, setShowTrackMeModal] = useState(false);
  const [showDualContrastModal, setShowDualContrastModal] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<SeasonalPeriod>(() =>
    detectSeasonalPeriodFromMonth(new Date().getMonth() + 1)
  );
  const [targetHeadwayMin, setTargetHeadwayMin] = useState<number>(10);
  const [isExportingContrast, setIsExportingContrast] = useState<'xlsx' | 'pdf' | null>(null);
  const [seasonalProfiles, setSeasonalProfiles] = useState<SeasonalProfileMap>(() =>
    loadSeasonalProfiles()
  );
  const seasonalSummary = useMemo(
    () =>
      compareHistoricalVsRealSchedules(
        fleetUnits,
        selectedSeason,
        liveRouteStats.durationMin
      ),
    [fleetUnits, selectedSeason, liveRouteStats.durationMin]
  );
  const headwaySim = useMemo(
    () => calculateHeadwayRequirements(seasonalSummary, targetHeadwayMin),
    [seasonalSummary, targetHeadwayMin]
  );
  const [reportUnitId, setReportUnitId] = useState(fleetUnits[0]?.id || 'unit-101');
  const [reportSystem, setReportSystem] = useState<MechanicalSystemType>('FRENOS_NEUMATICA');
  const [reportPriority, setReportPriority] = useState<IncidentPriority>('ALTA_FIN_VUELTA');
  const [reportDesc, setReportDesc] = useState('');

  // Diccionario de empleados por ID (usando Record<string, Employee> para evitar shadowing de Map)
  const employeeById: Record<string, Employee> = {};
  employees.forEach((emp) => {
    employeeById[emp.id] = emp;
  });

  const mechanics = employees.filter(
    (e) => e.puesto === 'MECANICO' && e.activo && e.estadoPerfil === 'APROBADO'
  );
  const reserveUnits = fleetUnits.filter((u) => u.estadoUnidad === 'RESERVA');
  const delayedUnits = fleetUnits.filter((u) => u.demoraMinutos >= 10 && u.estadoUnidad !== 'EN_TALLER');
  const activeIncidents = incidents.filter((inc) => inc.estado !== 'RESUELTA');

  const applyTrafficScenario = (scenario: TrafficScenario) => {
    setSelectedScenario(scenario);
    setIsRecalculating(true);

    const nowTime = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

    const multiplierByScenario: Record<TrafficScenario, number> = {
      NORMAL: 0.25,
      PICO_MANANA: 1.15,
      MEDIODIA_ESCOLAR: 1.0,
      TORMENTA_LLUVIA: 1.55,
    };
    const mult = multiplierByScenario[scenario];

    const updated = fleetUnits.map((u, idx) => {
      if (u.estadoUnidad === 'EN_TALLER' || u.estadoUnidad === 'RESERVA') {
        return { ...u, ultimaActualizacion: nowTime };
      }

      const baseDelay = idx % 2 === 1 ? 14 : idx === 0 ? 3 : 6;
      const newDelay = Math.max(0, Math.round(baseDelay * mult));
      const newRealDuration = u.duracionTeoricaMin + newDelay;
      const newSpeed =
        newDelay >= 12 ? 15 : newDelay >= 6 ? 28 : 45;
      const newCongestion =
        newDelay >= 10
          ? ('CONGESTION_CRITICA' as const)
          : newDelay >= 5
          ? ('MODERADO' as const)
          : ('FLUIDO' as const);

      return {
        ...u,
        demoraMinutos: newDelay,
        duracionTransitoRealMin: newRealDuration,
        velocidadKmh: newSpeed,
        nivelCongestion: newCongestion,
        estadoUnidad: newDelay >= 10 ? ('CON_DEMORA' as const) : ('EN_SERVICIO' as const),
        ultimaActualizacion: nowTime,
      };
    });

    setTimeout(() => {
      onUpdateFleetUnits(updated);
      setIsRecalculating(false);
    }, 350);
  };

  const handleSubmitIncident = (e: React.FormEvent) => {
    e.preventDefault();
    const targetUnit = fleetUnits.find((u) => u.id === reportUnitId);
    if (!targetUnit || !reportDesc.trim()) return;

    const assignedMechanic = mechanics[0];
    const driver =
      (targetUnit.choferTurnoMId && employeeById[targetUnit.choferTurnoMId]) ||
      employees.find((emp) => emp.puesto === 'CHOFER');

    const newInc: MechanicalIncident = {
      id: `inc-${Date.now()}`,
      unitId: targetUnit.id,
      interno: targetUnit.interno,
      patente: targetUnit.patente,
      reportadoPorId: driver?.id || 'emp-admin-1',
      reportadoPorNombre: driver ? `${driver.nombre} ${driver.apellido}` : 'Control Tráfico',
      mecanicoAsignadoId: assignedMechanic?.id,
      mecanicoAsignadoNombre: assignedMechanic
        ? `${assignedMechanic.nombre} ${assignedMechanic.apellido}`
        : undefined,
      sistema: reportSystem,
      prioridad: reportPriority,
      descripcion: reportDesc.trim(),
      estado: 'ABIERTA',
      fechaReporte: new Date().toISOString(),
    };

    onCreateIncident(newInc);
    setReportDesc('');
    setShowReportModal(false);
  };

  const selectedUnit = fleetUnits.find((u) => u.id === selectedUnitId) || null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Cabecera del Centro de Control de Tránsito, Relevos y Taller */}
      <div className="bg-gradient-to-br from-white via-white to-sky-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/20">
              <Navigation className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            </span>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Centro de Tránsito Google Maps, Relevos & Taller
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                googleMapsApiKey
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
              }`}
            >
              {googleMapsApiKey ? '🟢 Google Maps Routes API Activa' : '⚡ Telemetría Local + Radar Activo'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Monitoreo de demora por unidad (Corredor Tafí Viejo ↔ San Miguel de Tucumán), impacto en relevos inter-turno y estado mecánico de flota
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDualContrastModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs transition-all active:scale-95"
            title="Subir planilla de Horarios Teóricos + planilla de TrackMe para contrastarlas"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Contrastar Teórico vs. TrackMe</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTrackMeModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-all active:scale-95"
            title="Importar reporte Excel/CSV exportado desde TrackMe Red Bus"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Importar TrackMe (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 text-xs font-bold shadow-xs transition-all active:scale-95"
          >
            <Key className="w-3.5 h-3.5 text-amber-500" />
            <span>{googleMapsApiKey ? 'Configurar Maps API Key' : 'Conectar Google Maps Key'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-bold shadow-md shadow-amber-500/20 transition-all active:scale-95"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Reportar Falla / Orden a Taller</span>
          </button>
        </div>
      </div>

      {/* KPIs Operativos de Flota */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Unidades en Servicio</span>
            <Bus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {fleetUnits.filter((u) => u.estadoUnidad === 'EN_SERVICIO' || u.estadoUnidad === 'CON_DEMORA').length}
            </span>
            <span className="text-xs text-slate-500">/ {fleetUnits.length} coches</span>
          </div>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold block mt-1">
            {reserveUnits.length} coche(s) en Reserva listos
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Demora Crítica / Relevos</span>
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-black text-rose-600 dark:text-rose-400">
              {delayedUnits.length}
            </span>
            <span className="text-xs text-slate-500">unidades (+10 min)</span>
          </div>
          <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold block mt-1">
            {delayedUnits.length > 0 ? 'Riesgo de atraso en relevo 14:00 hs' : 'Todos los relevos en horario'}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Tiempo Vuelta Corredor</span>
            <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {liveRouteStats.durationMin} min
            </span>
            <span className="text-xs text-slate-500">({liveRouteStats.distanceKm} km)</span>
          </div>
          <span className="text-[11px] text-slate-500 block mt-1">
            Teórico diagrama: 52 min • Tafí Viejo ↔ Terminal
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Órdenes de Taller Activas</span>
            <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {activeIncidents.length}
            </span>
            <span className="text-xs text-slate-500">
              ({fleetUnits.filter((u) => u.estadoUnidad === 'EN_TALLER').length} en fosa)
            </span>
          </div>
          <span className="text-[11px] text-slate-500 block mt-1">
            {mechanics.length} mecánicos homologados en guardia
          </span>
        </div>
      </div>

      {/* Contrastación: Horarios Teóricos Históricos vs. Tránsito Real por Época del Año */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20 shrink-0">
              <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                Contrastación: Horario Teórico Histórico vs. Tránsito Real ({seasonalSummary.season.label})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {seasonalSummary.season.description} • Teórico promedio:{' '}
                <strong>{seasonalSummary.promedioTeoricoHistoricoMin} min</strong> vs. Sugerido estacional:{' '}
                <strong className="text-indigo-600 dark:text-indigo-400">
                  {seasonalSummary.promedioSugeridoEstacionalMin} min
                </strong>{' '}
                (brecha +{seasonalSummary.brechaPromedioMin} min).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(SEASON_CONFIG) as SeasonalPeriod[]).map((seasonKey) => {
              const def = SEASON_CONFIG[seasonKey];
              const isSelected = selectedSeason === seasonKey;
              const savedDays = seasonalProfiles[seasonKey]?.totalSampleDays ?? 0;
              return (
                <button
                  key={seasonKey}
                  type="button"
                  onClick={() => setSelectedSeason(seasonKey)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                  }`}
                >
                  {def.shortLabel} ({def.monthsLabel})
                  {savedDays > 0 && (
                    <span className="ml-1 opacity-85 font-extrabold">• {savedDays}d</span>
                  )}
                </button>
              );
            })}

            {seasonalProfiles[selectedSeason] && (
              <button
                type="button"
                onClick={() => {
                  const prof = seasonalProfiles[selectedSeason];
                  if (!prof) return;
                  onUpdateFleetUnits(applySeasonalProfileToFleet(fleetUnits, prof));
                }}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-extrabold transition-all active:scale-95"
                title="Aplicar los horarios promediados acumulados para esta época"
              >
                Aplicar Perfil ({seasonalProfiles[selectedSeason]!.totalSampleDays}d)
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const next = accumulateSeasonalProfile(
                  selectedSeason,
                  seasonalSummary.comparisons,
                  1,
                  seasonalProfiles
                );
                setSeasonalProfiles(next);
              }}
              disabled={seasonalSummary.comparisons.length === 0}
              className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold transition-all active:scale-95 disabled:opacity-45"
              title="Acumular la medición actual (+1 día) al perfil histórico de esta época"
            >
              +1 Día al Perfil
            </button>

            <button
              type="button"
              onClick={async () => {
                setIsExportingContrast('xlsx');
                try {
                  await exportSeasonalContrastToExcel(seasonalSummary, headwaySim);
                } finally {
                  setIsExportingContrast(null);
                }
              }}
              disabled={isExportingContrast !== null || seasonalSummary.comparisons.length === 0}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold transition-all active:scale-95 disabled:opacity-45"
              title="Descargar Contrastación y Simulador de Frecuencia en Excel (.xlsx)"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{isExportingContrast === 'xlsx' ? 'Exportando...' : 'Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                setIsExportingContrast('pdf');
                try {
                  await exportSeasonalContrastToPdf(seasonalSummary, headwaySim);
                } finally {
                  setIsExportingContrast(null);
                }
              }}
              disabled={isExportingContrast !== null || seasonalSummary.comparisons.length === 0}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold transition-all active:scale-95 disabled:opacity-45"
              title="Descargar Informe Ejecutivo de Contrastación en PDF"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{isExportingContrast === 'pdf' ? 'Generando...' : 'PDF (.pdf)'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const recalibrated = recalibrateFleetTheoreticalTimes(
                  fleetUnits,
                  seasonalSummary.comparisons
                );
                onUpdateFleetUnits(recalibrated);
              }}
              disabled={seasonalSummary.brechaPromedioMin <= 0}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shadow-xs transition-all active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
              title="Actualizar la duración teórica base de las unidades según la época del año"
            >
              Recalibrar Tiempos Teóricos
            </button>
          </div>
        </div>

        {/* Simulador de Impacto en Relevos y Coches Necesarios para Frecuencia */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
              <Bus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Simulador de Frecuencia Objetivo:</span>
            </span>
            <div className="flex items-center gap-1.5">
              {[8, 10, 12, 15, 20].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setTargetHeadwayMin(mins)}
                  className={`px-2 py-1 rounded-lg font-bold text-[11px] border transition-all ${
                    targetHeadwayMin === mins
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  c/ {mins} min
                </button>
              ))}
              <input
                type="number"
                min={3}
                max={60}
                value={targetHeadwayMin}
                onChange={(e) => setTargetHeadwayMin(Math.max(3, Math.min(60, Number(e.target.value) || 10)))}
                className="w-14 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono font-bold text-slate-900 dark:text-white text-[11px]"
                aria-label="Frecuencia objetivo en minutos"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 tabular-nums">
            <span className="text-slate-600 dark:text-slate-300">
              Teórico: <strong>{headwaySim.teoricoCochesNecesarios} coches</strong>
            </span>
            <span className="text-slate-400">→</span>
            <span className="text-indigo-700 dark:text-indigo-300 font-extrabold">
              Real {seasonalSummary.season.shortLabel}: {headwaySim.sugeridoCochesNecesarios} coches
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                headwaySim.cochesAdicionales > 0
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {headwaySim.cochesAdicionales > 0
                ? `+${headwaySim.cochesAdicionales} coche(s) extra necesarios`
                : 'Flota suficiente'}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-2xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-2.5 font-bold">Unidad</th>
                <th className="p-2.5 font-bold">Teórico Histórico</th>
                <th className="p-2.5 font-bold">Real Medido</th>
                <th className="p-2.5 font-bold">Sugerido {seasonalSummary.season.shortLabel}</th>
                <th className="p-2.5 font-bold">Brecha</th>
                <th className="p-2.5 font-bold">Relevo Est.</th>
                <th className="p-2.5 font-bold">Diagnóstico</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {seasonalSummary.comparisons.map((c) => (
                <tr key={c.unitId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="p-2.5 font-extrabold text-slate-900 dark:text-white">
                    {c.interno} <span className="text-slate-400 font-normal">({c.patente})</span>
                  </td>
                  <td className="p-2.5 font-mono text-slate-600 dark:text-slate-300">
                    {c.teoricoHistoricoMin} min
                  </td>
                  <td className="p-2.5 font-mono font-bold text-slate-900 dark:text-white">
                    {c.realMedidoMin} min
                  </td>
                  <td className="p-2.5 font-mono font-extrabold text-indigo-600 dark:text-indigo-400">
                    {c.sugeridoEstacionalMin} min
                  </td>
                  <td className="p-2.5 font-mono font-bold">
                    +{c.brechaMin} min ({c.brechaPct}%)
                  </td>
                  <td className="p-2.5 font-mono">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        c.relevoRiesgo === 'CRITICO'
                          ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                          : c.relevoRiesgo === 'DESFASADO'
                          ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {c.relevoImpactoMin > 0 ? `+${c.relevoImpactoMin} min` : 'En horario'}
                    </span>
                  </td>
                  <td className="p-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        c.status === 'SUBESTIMADO_CRONICO'
                          ? 'bg-rose-600 text-white'
                          : c.status === 'AJUSTE_LEVE'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {c.status === 'SUBESTIMADO_CRONICO'
                        ? 'Teórico Desactualizado'
                        : c.status === 'AJUSTE_LEVE'
                        ? 'Ajuste Leve'
                        : 'En Rango'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selector de Franja / Clima + Mapa de Tránsito (Google Maps SDK o Radar Interactivo) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6">
        {/* Columna Izquierda (7 cols): Mapa de Flota Google Maps / Radar Corredor */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Mapa de Unidades y Demoras en Tiempo Real</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Simula condiciones de tránsito o usa Google Maps Routes API para recalcular el desvío de cada coche
              </p>
            </div>

            {/* Botones de escenario de tráfico */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => applyTrafficScenario('NORMAL')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold border transition-all ${
                  selectedScenario === 'NORMAL'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Fluido</span>
              </button>
              <button
                type="button"
                onClick={() => applyTrafficScenario('PICO_MANANA')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold border transition-all ${
                  selectedScenario === 'PICO_MANANA'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Hora Pico</span>
              </button>
              <button
                type="button"
                onClick={() => applyTrafficScenario('TORMENTA_LLUVIA')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold border transition-all ${
                  selectedScenario === 'TORMENTA_LLUVIA'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <CloudRain className="w-3.5 h-3.5" />
                <span>Lluvia / Corte</span>
              </button>
              <button
                type="button"
                onClick={() => applyTrafficScenario(selectedScenario)}
                className="p-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 hover:bg-sky-100"
                title="Recalcular telemetría ahora"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRecalculating ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Superficie del Mapa: @vis.gl/react-google-maps con AdvancedMarker si hay API Key, o Radar Interactivo del Corredor */}
          {googleMapsApiKey ? (
            <div className="w-full h-[280px] sm:h-[360px] lg:h-[400px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 relative">
              <APIProvider apiKey={googleMapsApiKey} libraries={['routes', 'marker']}>
                <GoogleMap
                  style={{ width: '100%', height: '100%' }}
                  defaultCenter={CORRIDOR_CENTER}
                  defaultZoom={12}
                  mapId="DEMO_MAP_ID"
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_git_agentskills_v1']}
                >
                  <CorridorRouteLayer
                    onRouteCalculated={(durationMin, distanceKm) =>
                      setLiveRouteStats({ durationMin, distanceKm })
                    }
                  />

                  {fleetUnits.map((unit) => {
                    const isDelayed = unit.demoraMinutos >= 10;
                    const isWorkshop = unit.estadoUnidad === 'EN_TALLER';
                    const isReserve = unit.estadoUnidad === 'RESERVA';
                    const badgeColor = isWorkshop
                      ? 'bg-slate-700 border-slate-500 text-white'
                      : isReserve
                      ? 'bg-indigo-600 border-indigo-300 text-white'
                      : isDelayed
                      ? 'bg-rose-600 border-rose-200 text-white'
                      : unit.demoraMinutos >= 5
                      ? 'bg-amber-500 border-amber-200 text-slate-950'
                      : 'bg-emerald-600 border-emerald-200 text-white';

                    return (
                      <AdvancedMarker
                        key={unit.id}
                        position={{ lat: unit.lat, lng: unit.lng }}
                        onClick={() => setSelectedUnitId(unit.id)}
                      >
                        <div
                          className={`px-2.5 py-1 rounded-full border-2 shadow-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-transform hover:scale-105 ${badgeColor}`}
                        >
                          <span>🚍 {unit.interno.replace('Interno ', '')}</span>
                          {unit.estadoUnidad !== 'EN_TALLER' && unit.estadoUnidad !== 'RESERVA' && (
                            <span className="tabular-nums">+{unit.demoraMinutos}m</span>
                          )}
                        </div>
                      </AdvancedMarker>
                    );
                  })}

                  {selectedUnit && (
                    <InfoWindow
                      position={{ lat: selectedUnit.lat, lng: selectedUnit.lng }}
                      onCloseClick={() => setSelectedUnitId(null)}
                    >
                      <div className="p-1 text-slate-900 text-xs space-y-1 max-w-[230px]">
                        <p className="font-extrabold text-sm">
                          {selectedUnit.interno} ({selectedUnit.patente})
                        </p>
                        <p className="text-[11px] text-slate-600">{selectedUnit.linea}</p>
                        <p className="text-[11px] font-semibold">
                          📍 {selectedUnit.tramoActual}
                        </p>
                        <p className="text-[11px] font-bold">
                          ⏱️ Demora: +{selectedUnit.demoraMinutos} min ({selectedUnit.velocidadKmh} km/h)
                        </p>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            /* Radar Esquemático Interactivo del Corredor Tafí Viejo - Diagonal - Av. Mate de Luna - Terminal Tucumán */
            <div className="w-full rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 text-white p-3.5 sm:p-5 border border-slate-800 space-y-4 relative overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="font-bold text-sky-300">
                    Radar Telemetría en Vivo: Corredor Metropolitano Ruta 314 / Av. Mate de Luna
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="text-[11px] font-bold text-amber-300 hover:underline flex items-center gap-1"
                >
                  <Key className="w-3 h-3 shrink-0" />
                  <span>Activar Mapa Google Maps 2D/3D con Demo Key</span>
                </button>
              </div>

              {/* Línea Troncal Visual con Estaciones de Control y Relevos */}
              <div className="relative pt-3 pb-2 px-1">
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden flex">
                  <div className="w-1/3 bg-emerald-500/80" title="Tramo Tafí Viejo - Lomas (Fluido)" />
                  <div className="w-1/3 bg-amber-500/80" title="Tramo Diagonal Lechesi - Camino del Perú (Moderado)" />
                  <div className="w-1/3 bg-rose-500/85" title="Tramo Av. Mate de Luna - Centro - Terminal (Congestión)" />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] text-slate-300 font-bold mt-2.5">
                  <span className="truncate">🏁 Cabecera Tafí Viejo</span>
                  <span className="truncate sm:text-center">🛣️ Diagonal / Lomas</span>
                  <span className="truncate sm:text-center">🚦 Av. Mate de Luna</span>
                  <span className="truncate sm:text-right">🏢 Terminal Tucumán</span>
                </div>
              </div>

              {/* Tarjetas Interactivas de Unidades sobre el Corredor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {fleetUnits.map((unit) => {
                  const driverM = unit.choferTurnoMId ? employeeById[unit.choferTurnoMId] : undefined;
                  const driverT = unit.choferTurnoTId ? employeeById[unit.choferTurnoTId] : undefined;
                  const isDelayed = unit.demoraMinutos >= 10 && unit.estadoUnidad !== 'EN_TALLER';

                  return (
                    <div
                      key={unit.id}
                      onClick={() => setSelectedUnitId(unit.id)}
                      className={`p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                        unit.estadoUnidad === 'EN_TALLER'
                          ? 'bg-slate-800/70 border-slate-700 text-slate-300'
                          : unit.estadoUnidad === 'RESERVA'
                          ? 'bg-indigo-950/60 border-indigo-700/70 text-indigo-100'
                          : isDelayed
                          ? 'bg-rose-950/70 border-rose-500/70 text-white shadow-md shadow-rose-950/50'
                          : 'bg-slate-800/90 border-slate-700/90 text-slate-100 hover:border-sky-500/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm">{unit.interno}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/30 text-slate-300">
                            {unit.patente}
                          </span>
                        </div>

                        {unit.estadoUnidad === 'EN_TALLER' ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-extrabold">
                            🔧 EN TALLER
                          </span>
                        ) : unit.estadoUnidad === 'RESERVA' ? (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/40 text-[10px] font-extrabold">
                            🛡️ RESERVA
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                              isDelayed
                                ? 'bg-rose-500 text-white'
                                : unit.demoraMinutos >= 5
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                            }`}
                          >
                            {unit.demoraMinutos === 0
                              ? 'En Horario (0m)'
                              : `+${unit.demoraMinutos} min demora`}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-300 truncate">📍 {unit.tramoActual}</p>

                      {(unit.kmRecorridosTrackMe !== undefined || unit.adherenciaPct !== undefined) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                          {unit.kmRecorridosTrackMe !== undefined && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/30 font-semibold tabular-nums">
                              🛣️ {unit.kmRecorridosTrackMe} km
                            </span>
                          )}
                          {unit.adherenciaPct !== undefined && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-semibold tabular-nums">
                              🎯 {unit.adherenciaPct}% adherencia
                            </span>
                          )}
                        </div>
                      )}

                      {unit.estadoUnidad !== 'RESERVA' && (
                        <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-300">
                          <span className="truncate">
                            M: <strong>{driverM ? `${driverM.nombre} ${driverM.apellido}` : '—'}</strong>
                          </span>
                          <ArrowRight className="w-3 h-3 text-sky-400 shrink-0" />
                          <span className="truncate">
                            T ({unit.horarioRelevoTeoricoM_T}):{' '}
                            <strong>{driverT ? `${driverT.nombre} ${driverT.apellido}` : '—'}</strong>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Columna Derecha (5 cols): Motor de Impacto en Relevos (Mejora 1) */}
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-card flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/20">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    Impacto de Tránsito en Relevos (Turno M → Turno T)
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Detecta si la demora de una unidad retrasa la toma de servicio del chofer entrante
                  </p>
                </div>
              </div>
            </div>

            {delayedUnits.length === 0 ? (
              <div className="p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  100% de Relevos Garantizados en Horario
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Ninguna unidad supera los +10 minutos de desvío. Los choferes del Turno Tarde toman servicio a las 14:00 hs sin impacto en su descanso interjornada.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {delayedUnits.map((unit) => {
                  const outgoingDriver = unit.choferTurnoMId ? employeeById[unit.choferTurnoMId] : undefined;
                  const incomingDriver = unit.choferTurnoTId ? employeeById[unit.choferTurnoTId] : undefined;
                  const availableReserve = reserveUnits[0];

                  return (
                    <div
                      key={unit.id}
                      className="p-3.5 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-rose-900 dark:text-rose-200 text-sm flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span>
                            {unit.interno} • Atraso +{unit.demoraMinutos} min
                          </span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
                          Relevo {unit.horarioRelevoTeoricoM_T} hs en {unit.cabeceraRelevo}
                        </span>
                      </div>

                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        El coche conducido por{' '}
                        <strong>
                          {outgoingDriver ? `${outgoingDriver.nombre} ${outgoingDriver.apellido}` : 'Chofer M'}
                        </strong>{' '}
                        llegará a <strong>{unit.cabeceraRelevo}</strong> a las{' '}
                        <strong className="text-rose-700 dark:text-rose-300">
                          14:{unit.demoraMinutos.toString().padStart(2, '0')} hs
                        </strong>
                        , retrasando la salida de{' '}
                        <strong>
                          {incomingDriver ? `${incomingDriver.nombre} ${incomingDriver.apellido}` : 'Chofer T'}
                        </strong>{' '}
                        y generando exceso de jornada al chofer saliente.
                      </p>

                      {availableReserve ? (
                        <button
                          type="button"
                          onClick={() => onDispatchReserveUnit(unit.id, availableReserve.id)}
                          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-bold shadow-sm transition-all active:scale-98"
                        >
                          <Bus className="w-4 h-4" />
                          <span>
                            Despachar {availableReserve.interno} (Reserva) para Relevo Puntual 14:00 hs
                          </span>
                        </button>
                      ) : (
                        <div className="p-2 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-[11px] font-semibold">
                          Sin unidades de reserva libres en cabecera. Se notificó corrimiento de salida (+{unit.demoraMinutos} min).
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Resumen de Vínculo Unidad - Chofer - Turno */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Diagrama de Relevos por Coche (Mañana / Tarde / Noche)
            </h3>
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
              {fleetUnits
                .filter((u) => u.estadoUnidad !== 'RESERVA')
                .map((u) => {
                  const chM = u.choferTurnoMId ? employeeById[u.choferTurnoMId] : undefined;
                  const chT = u.choferTurnoTId ? employeeById[u.choferTurnoTId] : undefined;
                  const chN = u.choferTurnoNId ? employeeById[u.choferTurnoNId] : undefined;
                  return (
                    <div
                      key={u.id}
                      className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {u.interno}{' '}
                        <span className="text-slate-400 font-normal">({u.cabeceraRelevo})</span>
                      </span>
                      <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 font-semibold">
                          M: {chM ? chM.apellido : '—'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-semibold">
                          T: {chT ? chT.apellido : '—'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 font-semibold">
                          N: {chN ? chN.apellido : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>

      {/* Módulo de Taller y Órdenes de Reparación Vinculadas con Mecánicos (Mejora 3) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20">
              <Wrench className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Taller Central & Órdenes de Reparación de Flota
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reportes pre-salida de choferes y asignación directa a mecánicos de guardia
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold transition-all self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva Orden de Reparación</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {incidents.map((inc) => {
            const isResolved = inc.estado === 'RESUELTA';
            return (
              <div
                key={inc.id}
                className={`p-4 rounded-2xl border text-xs flex flex-col justify-between gap-3 transition-all ${
                  isResolved
                    ? 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 opacity-80'
                    : inc.prioridad === 'CRITICA_PARADA'
                    ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                    : 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200/80 dark:border-amber-800/50'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                      {inc.interno} ({inc.patente})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        inc.estado === 'RESUELTA'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : inc.estado === 'EN_REPARACION'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {inc.estado === 'RESUELTA'
                        ? 'ALTA MECÁNICA'
                        : inc.estado === 'EN_REPARACION'
                        ? 'EN FOSA / REPARACIÓN'
                        : 'ORDEN ABIERTA'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold">
                      {SYSTEM_LABELS[inc.sistema]}
                    </span>
                    <span className="text-slate-500">
                      • Reportó: <strong>{inc.reportadoPorNombre}</strong>
                    </span>
                  </div>

                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {inc.descripcion}
                  </p>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    🔧 Mecánico a cargo:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {inc.mecanicoAsignadoNombre || 'Guardia de Taller'}
                    </strong>
                  </p>
                </div>

                {!isResolved && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    {inc.estado === 'ABIERTA' && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateIncidentStatus(
                            inc.id,
                            'EN_REPARACION',
                            mechanics[0]?.id,
                            'Unidad ingresada a fosa para intervención.'
                          )
                        }
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-all"
                      >
                        Ingresar a Fosa
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateIncidentStatus(
                          inc.id,
                          'RESUELTA',
                          inc.mecanicoAsignadoId || mechanics[0]?.id,
                          'Reparación verificada. Unidad vuelve a servicio activo.'
                        )
                      }
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-all"
                    >
                      Dar Alta Mecánica
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal para reportar falla mecánica */}
      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="ts-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
        >
          <div className="ts-modal-panel bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl animate-modal-panel text-xs">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Nueva Orden de Reparación a Taller
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitIncident} className="space-y-3.5">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Unidad / Interno:
                </label>
                <select
                  value={reportUnitId}
                  onChange={(e) => setReportUnitId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 font-semibold"
                >
                  {fleetUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.interno} ({u.patente}) - {u.linea}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Sistema Afectado:
                  </label>
                  <select
                    value={reportSystem}
                    onChange={(e) => setReportSystem(e.target.value as MechanicalSystemType)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 font-semibold"
                  >
                    {(Object.keys(SYSTEM_LABELS) as MechanicalSystemType[]).map((sys) => (
                      <option key={sys} value={sys}>
                        {SYSTEM_LABELS[sys]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Severidad:
                  </label>
                  <select
                    value={reportPriority}
                    onChange={(e) => setReportPriority(e.target.value as IncidentPriority)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 font-semibold"
                  >
                    <option value="CRITICA_PARADA">Crítica (Ingresa a Fosa)</option>
                    <option value="ALTA_FIN_VUELTA">Revisar al Fin de Vuelta</option>
                    <option value="PREVENTIVA">Mantenimiento Preventivo</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Descripción de la Falla Detectada:
                </label>
                <textarea
                  rows={3}
                  required
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  placeholder="Ej: Pérdida de aire en pulmón de suspensión delantero derecho..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                >
                  Enviar Orden al Taller
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TrackMeImportModal
        isOpen={showTrackMeModal}
        onClose={() => setShowTrackMeModal(false)}
        fleetUnits={fleetUnits}
        onApplyFleetUnits={onUpdateFleetUnits}
      />

      <DualScheduleContrastModal
        isOpen={showDualContrastModal}
        onClose={() => setShowDualContrastModal(false)}
        fleetUnits={fleetUnits}
        initialSeason={selectedSeason}
        onAccumulateSeasonProfile={(seasonUsed, comparisons, sampleWeight) => {
          const next = accumulateSeasonalProfile(
            seasonUsed,
            comparisons,
            sampleWeight,
            seasonalProfiles
          );
          setSeasonalProfiles(next);
        }}
        onApplyFleetUnits={(updatedUnits, seasonUsed) => {
          setSelectedSeason(seasonUsed);
          onUpdateFleetUnits(updatedUnits);
        }}
      />
    </div>
  );
};
