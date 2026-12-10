import React, { useEffect, useState, useCallback } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  HelpCircle,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';

export type TutorialMissionId =
  | 'theme'
  | 'matrix_edit'
  | 'audit_view'
  | 'ai_optimize'
  | 'fleet_view'
  | 'requests_resolve'
  | 'staff_view'
  | 'reports_view'
  | 'copilot_view';

export type TutorialChapter =
  | 'Cabina & Diagramación'
  | 'Legal, IA & Tránsito'
  | 'RR.HH., Informes & Chat IA';

export interface TutorialMission {
  id: TutorialMissionId;
  number: number;
  chapter: TutorialChapter;
  title: string;
  subtitle: string;
  objective: string;
  xp: number;
  targetSelector: string;
  hint?: string;
}

export const TUTORIAL_MISSIONS: TutorialMission[] = [
  {
    id: 'theme',
    number: 1,
    chapter: 'Cabina & Diagramación',
    title: 'Calibrar Modo Visual',
    subtitle: 'Cabina Diurna & Nocturna',
    objective: 'Haz clic en "Noche" o "Día" en el selector superior para alternar el entorno visual.',
    xp: 100,
    targetSelector: '[data-tour="theme-switcher"]',
    hint: 'El sistema arranca en Modo Día optimizado para oficina; puedes pasar a Modo Noche en guardia nocturna.',
  },
  {
    id: 'matrix_edit',
    number: 2,
    chapter: 'Cabina & Diagramación',
    title: 'Comando Táctico de Grilla',
    subtitle: 'Asignación Directa de Turnos',
    objective: 'Haz clic en la celda/selector iluminado y cambia el turno del empleado (M, T, N o F).',
    xp: 150,
    targetSelector: '[data-tour="matrix-cell-target"]',
    hint: 'En escritorio también puedes presionar las teclas M, T, N o F directamente sobre la celda enfocada.',
  },
  {
    id: 'audit_view',
    number: 3,
    chapter: 'Legal, IA & Tránsito',
    title: 'Radar de Riesgo Laboral',
    subtitle: 'Semáforo LCT 20.744 & UTA',
    objective: 'Abre la pestaña "Auditoría Legal & Semáforo" para inspeccionar infracciones y multas evitadas.',
    xp: 150,
    targetSelector: '[data-tour="tab-audit"]',
    hint: 'Cada infracción de descanso interjornada (<12h) o racha mayor a 6 días queda auditada al instante.',
  },
  {
    id: 'ai_optimize',
    number: 4,
    chapter: 'Legal, IA & Tránsito',
    title: 'Piloto Automático con IA',
    subtitle: 'Optimización Legal al 100%',
    objective: 'Pulsa "Optimizar con IA", ejecuta el generador y aplica el diagrama al mes.',
    xp: 250,
    targetSelector: '[data-tour="ai-optimizer-trigger"]',
    hint: 'El motor heurístico + Gemini garantiza francos mínimos, descansos de 48h semanales y 0 infracciones.',
  },
  {
    id: 'fleet_view',
    number: 5,
    chapter: 'Legal, IA & Tránsito',
    title: 'Tránsito, TrackMe & Contrastación',
    subtitle: 'Horarios Reales, Frecuencia & Taller',
    objective: 'Abre "Tránsito Google Maps, Relevos & Taller" para explorar el mapa, TrackMe y la contrastación por época.',
    xp: 200,
    targetSelector: '[data-tour="tab-fleet"]',
    hint: 'Puedes subir múltiples planillas de TrackMe, simular coches para frecuencia y exportar en Excel o PDF.',
  },
  {
    id: 'requests_resolve',
    number: 6,
    chapter: 'RR.HH., Informes & Chat IA',
    title: 'Resolución Operativa',
    subtitle: 'Buzón de Solicitudes & Permutas',
    objective: 'Ingresa al "Buzón de Solicitudes" y aprueba o rechaza una petición del personal.',
    xp: 200,
    targetSelector: '[data-tour="tab-requests"]',
    hint: 'Al aprobar cambios o permutas 1 a 1, el diagrama mensual se actualiza de forma automática e inmediata.',
  },
  {
    id: 'staff_view',
    number: 7,
    chapter: 'RR.HH., Informes & Chat IA',
    title: 'Gestión de Personal & Carga Masiva',
    subtitle: 'Altas Excel/CSV, Fotos & Licencias',
    objective: 'Abre "Gestión de Personal" para ver la nómina, importación masiva y alertas de vencimientos.',
    xp: 150,
    targetSelector: '[data-tour="tab-staff"]',
    hint: 'Cada chofer, mecánico o inspector recibe alertas de sus propias licencias por vencer y puede subir su foto.',
  },
  {
    id: 'reports_view',
    number: 8,
    chapter: 'RR.HH., Informes & Chat IA',
    title: 'Informes Ejecutivos & PDF',
    subtitle: 'Gráficas de Cumplimiento & Flota',
    objective: 'Abre "Informes & PDF" para visualizar métricas ejecutivas y exportar reportes listos para gerencia.',
    xp: 150,
    targetSelector: '[data-tour="tab-reports"]',
    hint: 'Genera informes completos, de RR.HH./Legal o de Flota & Taller en un clic.',
  },
  {
    id: 'copilot_view',
    number: 9,
    chapter: 'RR.HH., Informes & Chat IA',
    title: 'Chat IA & Bot de Telegram',
    subtitle: 'Consultas en Vivo por Chat',
    objective: 'Haz clic en "Chat IA / Telegram" en la barra superior para abrir el copiloto operativo.',
    xp: 200,
    targetSelector: '[data-tour="telegram-copilot-trigger"]',
    hint: 'Consulta quién trabaja hoy, relevos críticos o contrastación de horarios directo desde Telegram o el panel.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface TutorialOverlayProps {
  phase: 'idle' | 'briefing' | 'active' | 'victory';
  missionIndex: number;
  xp: number;
  isReplay: boolean;
  activeTab: 'matrix' | 'fleet' | 'portal' | 'requests' | 'audit' | 'staff' | 'reports';
  isAIOptimizerOpen: boolean;
  onStartMissions: () => void;
  onExitTutorial: () => void;
  onFinishVictory: (resetDemo?: boolean) => void;
  onQuickNavigate?: (
    tab: 'matrix' | 'fleet' | 'portal' | 'requests' | 'audit' | 'staff' | 'reports'
  ) => void;
}

function findFirstVisibleElement(selector: string): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return el;
    }
  }
  return null;
}

function rectsOverlap(
  a: { top: number; left: number; width: number; height: number },
  b: { top: number; left: number; width: number; height: number },
  margin: number = 14
): boolean {
  return !(
    a.left + a.width + margin < b.left ||
    b.left + b.width + margin < a.left ||
    a.top + a.height + margin < b.top ||
    b.top + b.height + margin < a.top
  );
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  phase,
  missionIndex,
  xp,
  isReplay,
  activeTab,
  isAIOptimizerOpen,
  onStartMissions,
  onExitTutorial,
  onFinishVictory,
  onQuickNavigate,
}) => {
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [subStepLabel, setSubStepLabel] = useState<string>('');
  const [scrolledKey, setScrolledKey] = useState<string>('');
  const [hasOpenSurface, setHasOpenSurface] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const mission = TUTORIAL_MISSIONS[missionIndex] || TUTORIAL_MISSIONS[0];
  const totalMaxXp = TUTORIAL_MISSIONS.reduce((acc, m) => acc + m.xp, 0);

  // Expandir el HUD automáticamente al iniciar cada nueva misión
  useEffect(() => {
    setIsMinimized(false);
    setShowHint(false);
  }, [missionIndex, phase]);

  // Determinar selector dinámico según sub-estado real de la UI (desktop/móvil/modales)
  const resolveDynamicTarget = useCallback((): {
    selector: string;
    instruction: string;
    stepKey: string;
  } => {
    if (!mission) {
      return { selector: '[data-tour="theme-switcher"]', instruction: '', stepKey: 'none' };
    }

    if (mission.id === 'audit_view') {
      const tabVisible = findFirstVisibleElement('[data-tour="tab-audit"]');
      if (tabVisible) {
        return {
          selector: '[data-tour="tab-audit"]',
          instruction: mission.objective,
          stepKey: 'audit-tab',
        };
      }
      return {
        selector: '[data-tour="mobile-menu-btn"]',
        instruction: 'Abre el menú superior (☰) y selecciona "Auditoría Legal & Semáforo".',
        stepKey: 'audit-mobile-menu',
      };
    }

    if (mission.id === 'ai_optimize') {
      if (isAIOptimizerOpen) {
        const applyBtn = findFirstVisibleElement('[data-tour="ai-apply-btn"]');
        if (applyBtn) {
          return {
            selector: '[data-tour="ai-apply-btn"]',
            instruction: 'Paso 3/3: Pulsa "Aplicar al Diagrama Mensual" al pie del modal para impactar el resultado.',
            stepKey: 'ai-apply',
          };
        }
        return {
          selector: '[data-tour="ai-run-btn"]',
          instruction: 'Paso 2/3: Pulsa "Ejecutar Optimización IA" abajo a la derecha en este modal.',
          stepKey: 'ai-run',
        };
      }

      const triggerVisible = findFirstVisibleElement('[data-tour="ai-optimizer-trigger"]');
      if (triggerVisible) {
        return {
          selector: '[data-tour="ai-optimizer-trigger"]',
          instruction: 'Paso 1/3: Pulsa el botón iluminado para abrir el Asistente IA de Turnos.',
          stepKey: 'ai-open',
        };
      }
      return {
        selector: '[data-tour="mobile-menu-btn"]',
        instruction: 'Abre el menú superior (☰) y toca "Optimizar Diagrama con IA".',
        stepKey: 'ai-mobile-menu',
      };
    }

    if (mission.id === 'requests_resolve') {
      if (activeTab === 'requests') {
        return {
          selector: '[data-tour="requests-action"]',
          instruction: 'Paso 2/2: Haz clic en "Aprobar & Aplicar" (o "Rechazar") en la solicitud iluminada.',
          stepKey: 'requests-act',
        };
      }
      const tabVisible = findFirstVisibleElement('[data-tour="tab-requests"]');
      if (tabVisible) {
        return {
          selector: '[data-tour="tab-requests"]',
          instruction: 'Paso 1/2: Ingresa a la pestaña "Buzón de Solicitudes".',
          stepKey: 'requests-tab',
        };
      }
      return {
        selector: '[data-tour="mobile-menu-btn"]',
        instruction: 'Abre el menú superior (☰) y toca "Buzón de Solicitudes".',
        stepKey: 'requests-mobile-menu',
      };
    }

    if (mission.id === 'fleet_view' || mission.id === 'staff_view' || mission.id === 'reports_view') {
      const tabSelector =
        mission.id === 'fleet_view'
          ? '[data-tour="tab-fleet"]'
          : mission.id === 'staff_view'
          ? '[data-tour="tab-staff"]'
          : '[data-tour="tab-reports"]';
      const label =
        mission.id === 'fleet_view'
          ? 'Tránsito Google Maps, Relevos & Taller'
          : mission.id === 'staff_view'
          ? 'Gestión de Personal'
          : 'Informes & PDF';
      const tabVisible = findFirstVisibleElement(tabSelector);
      if (tabVisible) {
        return {
          selector: tabSelector,
          instruction: mission.objective,
          stepKey: `${mission.id}-tab`,
        };
      }
      return {
        selector: '[data-tour="mobile-menu-btn"]',
        instruction: `Abre el menú superior (☰) y selecciona "${label}".`,
        stepKey: `${mission.id}-mobile-menu`,
      };
    }

    if (mission.id === 'copilot_view') {
      return {
        selector: '[data-tour="telegram-copilot-trigger"]',
        instruction: mission.objective,
        stepKey: 'copilot-trigger',
      };
    }

    return {
      selector: mission.targetSelector,
      instruction: mission.objective,
      stepKey: mission.id,
    };
  }, [mission, activeTab, isAIOptimizerOpen]);

  useEffect(() => {
    if (phase !== 'active') {
      setSpotlightRect(null);
      setHasOpenSurface(false);
      return;
    }

    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });

      // Detectar si hay un modal o selector flotante abierto para acoplar el HUD arriba sin tapar nada
      const dialogOrPopover = findFirstVisibleElement('[role="dialog"], [data-matrix-popover="true"]');
      setHasOpenSurface(Boolean(dialogOrPopover) || isAIOptimizerOpen);

      const { selector, instruction, stepKey } = resolveDynamicTarget();
      setSubStepLabel(instruction);

      const el = findFirstVisibleElement(selector);
      if (!el) {
        setSpotlightRect(null);
        return;
      }

      if (scrolledKey !== stepKey) {
        setScrolledKey(stepKey);
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }

      const rect = el.getBoundingClientRect();
      const pad = 6;
      setSpotlightRect({
        top: Math.max(4, rect.top - pad),
        left: Math.max(4, rect.left - pad),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      });
    };

    measure();
    const interval = window.setInterval(measure, 110);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [phase, resolveDynamicTarget, scrolledKey, isAIOptimizerOpen]);

  if (phase === 'idle') return null;

  // FASE 1: BRIEFING INICIAL (Pantalla tipo videojuego al arrancar)
  if (phase === 'briefing') {
    return (
      <div
        data-tutorial-overlay="true"
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/55 dark:bg-slate-950/80 backdrop-blur-md animate-backdrop"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl w-full max-w-xl max-h-[92dvh] overflow-y-auto shadow-2xl animate-modal-panel">
          {/* Cabecera Hero */}
          <div className="p-5 sm:p-6 bg-gradient-to-br from-sky-50 via-white to-indigo-50/80 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/30 border-b border-slate-200/80 dark:border-slate-800 relative">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/25 flex-shrink-0">
                  <Compass className="w-6 h-6" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 mb-1">
                    <Sparkles className="w-3 h-3" />
                    Campaña de Entrenamiento
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Bienvenido a TurnoSmart Enterprise
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onExitTutorial}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
                title={isReplay ? 'Cerrar tutorial' : 'Omitir entrenamiento'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">
              Antes de asumir el control operativo de choferes, mecánicos e inspectores, supera estas{' '}
              <strong className="text-slate-900 dark:text-white">
                {TUTORIAL_MISSIONS.length} misiones prácticas en 3 bloques
              </strong>{' '}
              para dominar todas las herramientas (Turnos, TrackMe, RR.HH., Informes y Chat IA).
            </p>
          </div>

          {/* Lista de Misiones agrupada en 3 Bloques */}
          <div className="p-5 sm:p-6 space-y-3 text-xs max-h-[50dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-1">
              <span className="font-bold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400">
                Misiones del Tutorial (0 / {TUTORIAL_MISSIONS.length})
              </span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 px-2.5 py-0.5 rounded-full tabular-nums">
                Recompensa: {totalMaxXp} XP
              </span>
            </div>

            {(['Cabina & Diagramación', 'Legal, IA & Tránsito', 'RR.HH., Informes & Chat IA'] as TutorialChapter[]).map(
              (chapter) => (
                <div key={chapter} className="space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400 px-1 pt-1">
                    {chapter}
                  </div>
                  {TUTORIAL_MISSIONS.filter((m) => m.chapter === chapter).map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-extrabold text-sky-700 dark:text-sky-400 shadow-xs flex-shrink-0 tabular-nums text-[11px]">
                          {m.number}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {m.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {m.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold text-[11px] border border-sky-200/80 dark:border-sky-500/30 flex-shrink-0 tabular-nums">
                        +{m.xp} XP
                      </span>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>

          {/* Footer Acciones */}
          <div className="p-4 sm:p-5 bg-slate-50/90 dark:bg-slate-950/70 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span>Entrenamiento guiado en vivo (~90 seg)</span>
            </span>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onExitTutorial}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-all active:scale-95"
              >
                {isReplay ? 'Volver' : 'Omitir entrenamiento'}
              </button>
              <button
                type="button"
                onClick={onStartMissions}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-extrabold shadow-lg shadow-sky-600/25 hover:shadow-xl transition-all active:scale-95"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Comenzar Entrenamiento</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // FASE 3: PANTALLA DE VICTORIA
  if (phase === 'victory') {
    return (
      <div
        data-tutorial-overlay="true"
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/55 dark:bg-slate-950/80 backdrop-blur-md animate-backdrop"
      >
        <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-modal-panel text-center">
          <div className="p-6 bg-gradient-to-b from-emerald-50/90 via-white to-white dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/30 mb-4">
              <Trophy className="w-8 h-8" />
            </div>

            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 mb-2">
              <Award className="w-3.5 h-3.5" />
              Entrenamiento Completado
            </span>

            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              ¡Jefe de Operaciones Certificado!
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              Superaste las {TUTORIAL_MISSIONS.length} misiones con{' '}
              <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                {Math.max(xp, totalMaxXp)} XP
              </strong>
              . Ya puedes operar libremente todas las funciones de TurnoSmart Enterprise.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 text-[11px]">
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                <span className="font-black text-base text-slate-900 dark:text-white block tabular-nums">5 / 5</span>
                <span className="text-slate-500">Misiones</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                <span className="font-black text-base text-amber-600 dark:text-amber-400 block tabular-nums">
                  {totalMaxXp}
                </span>
                <span className="text-slate-500">Puntos XP</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                <span className="font-black text-base text-emerald-600 dark:text-emerald-400 block">100%</span>
                <span className="text-slate-500">Acceso</span>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-slate-50/90 dark:bg-slate-950/70 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onFinishVictory(false)}
              className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-md shadow-emerald-600/25 transition-all active:scale-95"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>¡Comenzar a Operar!</span>
            </button>

            <button
              type="button"
              onClick={() => onFinishVictory(true)}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-all active:scale-95"
              title="Restaura las infracciones de demostración iniciales"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reiniciar Demo</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // FASE 2: SPOTLIGHT INTERACTIVO EN VIVO + HUD NO INTRUSIVO
  const progressPct = Math.round((missionIndex / TUTORIAL_MISSIONS.length) * 100);

  // Calcular posición segura cuando no hay modal abierto (sin tocar jamás spotlightRect)
  const computeFloatingHudStyle = (): React.CSSProperties => {
    const cardW = Math.min(330, viewport.w - 24);
    const cardH = showHint ? 185 : 138;

    if (viewport.w < 640 || !spotlightRect) {
      const targetInLowerArea = spotlightRect && spotlightRect.top > 180;
      const bottomOffset = viewport.w < 768 ? '74px' : '16px';
      return {
        left: '12px',
        right: '12px',
        ...(targetInLowerArea ? { top: '10px' } : { bottom: bottomOffset }),
      };
    }

    // Candidatos de posición en escritorio/laptop evaluados para que jamás colisionen con el elemento iluminado
    const candidates: Array<{ top: number; left: number }> = [
      // 1. Debajo del objetivo (ideal para controles en Navbar)
      {
        top: spotlightRect.top + spotlightRect.height + 16,
        left: Math.max(16, Math.min(viewport.w - cardW - 16, spotlightRect.left)),
      },
      // 2. Esquina inferior derecha
      {
        top: viewport.h - cardH - 20,
        left: viewport.w - cardW - 20,
      },
      // 3. A la derecha del objetivo (ideal para celda Día 1 en la matriz)
      {
        top: Math.max(80, Math.min(viewport.h - cardH - 20, spotlightRect.top)),
        left: spotlightRect.left + spotlightRect.width + 20,
      },
      // 4. Esquina inferior izquierda
      {
        top: viewport.h - cardH - 20,
        left: 20,
      },
      // 5. Esquina superior derecha debajo del header
      {
        top: 84,
        left: viewport.w - cardW - 20,
      },
    ];

    // En la misión de edición de celda, priorizar esquina inferior derecha o derecha para dejar libre el popover debajo
    const orderedCandidates =
      mission.id === 'matrix_edit'
        ? [candidates[1], candidates[2], candidates[3], candidates[4], candidates[0]]
        : candidates;

    for (const c of orderedCandidates) {
      const fitsViewport =
        c.top >= 12 &&
        c.left >= 12 &&
        c.top + cardH <= viewport.h - 12 &&
        c.left + cardW <= viewport.w - 12;

      if (
        fitsViewport &&
        !rectsOverlap({ top: c.top, left: c.left, width: cardW, height: cardH }, spotlightRect, 20)
      ) {
        return {
          top: `${c.top}px`,
          left: `${c.left}px`,
          width: `${cardW}px`,
        };
      }
    }

    return {
      bottom: '16px',
      right: '16px',
      width: `${cardW}px`,
    };
  };

  return (
    <div data-tutorial-overlay="true" className="fixed inset-0 z-[58] pointer-events-none">
      {/* Si NO hay un modal/popover abierto, oscurecer suavemente alrededor del objetivo dejando el hueco clickeable */}
      {spotlightRect && !hasOpenSurface && (
        <>
          <div
            className="fixed left-0 right-0 top-0 bg-slate-900/40 dark:bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{ height: `${spotlightRect.top}px` }}
          />
          <div
            className="fixed left-0 bg-slate-900/40 dark:bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{
              top: `${spotlightRect.top}px`,
              width: `${spotlightRect.left}px`,
              height: `${spotlightRect.height}px`,
            }}
          />
          <div
            className="fixed right-0 bg-slate-900/40 dark:bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{
              top: `${spotlightRect.top}px`,
              left: `${spotlightRect.left + spotlightRect.width}px`,
              height: `${spotlightRect.height}px`,
            }}
          />
          <div
            className="fixed left-0 right-0 bottom-0 bg-slate-900/40 dark:bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{ top: `${spotlightRect.top + spotlightRect.height}px` }}
          />
        </>
      )}

      {/* Anillo pulsante sobre el botón/celda objetivo (funciona tanto en pantalla como dentro de modales sin oscurecer el modal) */}
      {spotlightRect && (
        <div
          className="fixed z-[68] pointer-events-none rounded-2xl border-2 border-sky-400 animate-spotlight-pulse transition-all duration-200"
          style={{
            top: `${spotlightRect.top}px`,
            left: `${spotlightRect.left}px`,
            width: `${spotlightRect.width}px`,
            height: `${spotlightRect.height}px`,
          }}
        />
      )}

      {/* ESTADO MINIMIZADO: Píldora compacta en esquina superior para despejar 100% la vista si el usuario lo prefiere */}
      {isMinimized ? (
        <div className="fixed top-2.5 right-3 z-[70] pointer-events-auto flex items-center gap-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-sky-300 dark:border-sky-500/50 rounded-full px-3.5 py-1.5 shadow-popover text-xs animate-popover">
          <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white font-extrabold text-[10px] tabular-nums">
            Misión {mission.number}/{TUTORIAL_MISSIONS.length}
          </span>
          <span className="font-bold text-slate-800 dark:text-slate-100 hidden xs:inline truncate max-w-[180px]">
            {mission.title}
          </span>
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="flex items-center gap-1 text-sky-600 dark:text-sky-400 font-extrabold hover:underline ml-1"
            title="Expandir instrucciones de la misión"
          >
            <span>Ver guía</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onExitTutorial}
            className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            title="Omitir entrenamiento"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : hasOpenSurface ? (
        /* MODO ACOPLADO SUPERIOR (Cuando hay un Modal o Popover abierto: ocupa la franja superior reservada sin tapar jamás el modal) */
        <div className="fixed top-2.5 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[calc(100%-2rem)] sm:max-w-2xl z-[70] pointer-events-auto bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-sky-200/90 dark:border-sky-500/40 rounded-2xl px-3.5 py-2.5 shadow-popover dark:shadow-2xl text-xs transition-all">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white font-extrabold text-[10px] tracking-wide flex-shrink-0 tabular-nums">
                MISIÓN {mission.number}/{TUTORIAL_MISSIONS.length}
              </span>
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-extrabold text-[10px] flex-shrink-0 tabular-nums">
                +{mission.xp} XP
              </span>
              <p className="text-slate-800 dark:text-slate-100 font-bold truncate">
                {subStepLabel || mission.objective}
              </p>
            </div>

            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={onExitTutorial}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Omitir entrenamiento"
              >
                Omitir
              </button>
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Minimizar barra de misión"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onExitTutorial}
                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Omitir entrenamiento"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(10, progressPct)}%` }}
            />
          </div>
        </div>
      ) : (
        /* TARJETA HUD COMPACTA Y NO SUPERPUESTA (Navegación general fuera de modales) */
        <div
          style={computeFloatingHudStyle()}
          className="fixed z-[70] pointer-events-auto bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-sky-200/90 dark:border-sky-500/40 rounded-2xl p-3.5 shadow-popover dark:shadow-2xl animate-modal-panel text-xs transition-all duration-200"
        >
          {/* Cabecera HUD */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white font-extrabold text-[10px] tracking-wide tabular-nums">
                MISIÓN {mission.number}/{TUTORIAL_MISSIONS.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-extrabold text-[10px] tabular-nums">
                {xp} XP • +{mission.xp}
              </span>
            </div>

            <div className="flex items-center gap-1">
              {mission.hint && (
                <button
                  type="button"
                  onClick={() => setShowHint(!showHint)}
                  className={`p-1 rounded-lg transition-colors ${
                    showHint
                      ? 'bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400'
                      : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Mostrar/ocultar pista"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Minimizar guía"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onExitTutorial}
                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Omitir entrenamiento"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Barra de Progreso */}
          <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-2.5">
            <div
              className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(10, progressPct)}%` }}
            />
          </div>

          <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
            {mission.title}
          </h3>
          <p className="text-slate-700 dark:text-slate-200 mt-0.5 leading-snug font-medium">
            {subStepLabel || mission.objective}
          </p>

          {showHint && mission.hint && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 bg-slate-50/90 dark:bg-slate-950/70 p-2 rounded-xl border border-slate-200/70 dark:border-slate-800">
              💡 {mission.hint}
            </p>
          )}

          {/* Pie de tarjeta con opción de omitir y fallback de navegación */}
          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExitTutorial}
              className="text-[11px] font-bold text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              Omitir entrenamiento
            </button>

            {!spotlightRect && onQuickNavigate && (mission.id === 'audit_view' || mission.id === 'requests_resolve') && (
              <button
                type="button"
                onClick={() => onQuickNavigate(mission.id === 'audit_view' ? 'audit' : 'requests')}
                className="flex items-center gap-1 px-3 py-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold transition-all active:scale-95"
              >
                <span>Ir a la sección</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
