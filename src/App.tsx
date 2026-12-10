import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import confetti from 'canvas-confetti';
import { Send } from 'lucide-react';
import { Navbar, NavTabId } from './components/layout/Navbar';
import { ShiftMatrix } from './components/matrix/ShiftMatrix';
import type { CopilotChatMessage } from './components/ai/TelegramCopilotDrawer';
import {
  TutorialOverlay,
  TUTORIAL_MISSIONS,
  TutorialMissionId,
} from './components/tutorial/TutorialOverlay';
import {
  ActivityLogEntry,
  Employee,
  FleetUnit,
  MechanicalIncident,
  MonthlyAssignments,
  MonthlyRoster,
  ShiftCode,
  StaffRequirement,
  SuggestionRequest,
  ThemeMode,
} from './types';
import { storageService, TutorialProgress } from './services/storageService';
import { auditEntireRoster, getEmployeeDocumentSummary } from './services/legalEngine';
import { generateHeuristicRoster } from './services/aiOptimizer';
import {
  CopilotAction,
  pollTelegramUpdates,
  processCopilotMessage,
  sendTelegramReply,
  TelegramBotInfo,
  verifyTelegramBotToken,
} from './services/aiCopilotService';
import { exportRosterToExcel } from './services/excelExport';
import { applyBulkImportToState, BulkImportPreviewResult } from './services/excelImport';
import {
  compareHistoricalVsRealSchedules,
  recalibrateFleetTheoreticalTimes,
} from './services/seasonalScheduleEngine';
import { getDaysInMonth, MONTH_NAMES, SHIFTS } from './data/constants';

const EmployeePortal = lazy(() =>
  import('./components/employee/EmployeePortal').then((m) => ({ default: m.EmployeePortal }))
);
const RequestsManager = lazy(() =>
  import('./components/admin/RequestsManager').then((m) => ({ default: m.RequestsManager }))
);
const LegalAuditPanel = lazy(() =>
  import('./components/legal/LegalAuditPanel').then((m) => ({ default: m.LegalAuditPanel }))
);
const StaffManager = lazy(() =>
  import('./components/admin/StaffManager').then((m) => ({ default: m.StaffManager }))
);
const FleetTrafficPanel = lazy(() =>
  import('./components/fleet/FleetTrafficPanel').then((m) => ({ default: m.FleetTrafficPanel }))
);
const AIOptimizerModal = lazy(() =>
  import('./components/ai/AIOptimizerModal').then((m) => ({ default: m.AIOptimizerModal }))
);
const TelegramCopilotDrawer = lazy(() =>
  import('./components/ai/TelegramCopilotDrawer').then((m) => ({
    default: m.TelegramCopilotDrawer,
  }))
);
const ApiKeyModal = lazy(() =>
  import('./components/common/ApiKeyModal').then((m) => ({ default: m.ApiKeyModal }))
);
const EmployeeDrawer360 = lazy(() =>
  import('./components/common/EmployeeDrawer360').then((m) => ({ default: m.EmployeeDrawer360 }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/common/CommandPaletteModal').then((m) => ({
    default: m.CommandPaletteModal,
  }))
);
const NotificationCenterDrawer = lazy(() =>
  import('./components/common/NotificationCenterDrawer').then((m) => ({
    default: m.NotificationCenterDrawer,
  }))
);
const BulkImportModal = lazy(() =>
  import('./components/admin/BulkImportModal').then((m) => ({ default: m.BulkImportModal }))
);

import { useRosterHistory } from './hooks/useRosterHistory';
import { cloudSyncService } from './services/cloudSyncService';

const LoginModal = lazy(() =>
  import('./components/auth/LoginModal').then((m) => ({ default: m.LoginModal }))
);
const ReportsDashboard = lazy(() =>
  import('./components/reports/ReportsDashboard').then((m) => ({
    default: m.ReportsDashboard,
  }))
);

export const App: React.FC = () => {
  // Modo Día / Modo Noche (arranca en Modo Día por defecto)
  const [theme, setTheme] = useState<ThemeMode>(() => storageService.getTheme());

  // Período Activo del Diagrama (Año y Mes)
  const [currentYear, setCurrentYear] = useState<number>(2026);
  const [currentMonth, setCurrentMonth] = useState<number>(11);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
      root.style.colorScheme = 'dark';
      document.body.className = 'bg-slate-950 text-slate-100 min-h-screen overflow-x-hidden transition-colors duration-300';
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
      root.style.colorScheme = 'light';
      document.body.className = 'bg-[#f4f7fb] text-slate-900 min-h-screen overflow-x-hidden transition-colors duration-300';
    }
    storageService.saveTheme(theme);
  }, [theme]);

  // Estado principal persistente
  const [employees, setEmployees] = useState<Employee[]>(() => storageService.getEmployees());
  const [roster, setRoster] = useState<MonthlyRoster>(() => storageService.getRoster(2026, 11));
  const [suggestions, setSuggestions] = useState<SuggestionRequest[]>(() => storageService.getSuggestions());
  const [requirements, setRequirements] = useState<StaffRequirement[]>(() => storageService.getRequirements());
  const [fleetUnits, setFleetUnits] = useState<FleetUnit[]>(() => storageService.getFleetUnits());
  const [incidents, setIncidents] = useState<MechanicalIncident[]>(() =>
    storageService.getMechanicalIncidents()
  );
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState<string>(() =>
    storageService.getGoogleMapsApiKey()
  );

  // Bitácora de Actividad Reciente persistente y Modales UX Enterprise
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>(() =>
    storageService.getActivityLog()
  );
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [selectedEmployee360Id, setSelectedEmployee360Id] = useState<string | null>(null);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  // Copiloto IA Operativo & Puente Bidireccional con Telegram Bot
  const [isTelegramCopilotOpen, setIsTelegramCopilotOpen] = useState(false);
  const [copilotReferenceDay, setCopilotReferenceDay] = useState<number>(10);
  const [isCopilotProcessing, setIsCopilotProcessing] = useState(false);
  const [telegramToken, setTelegramToken] = useState<string>(() =>
    storageService.getTelegramBotToken()
  );
  const [isTelegramLive, setIsTelegramLive] = useState(false);
  const [telegramBotInfo, setTelegramBotInfo] = useState<TelegramBotInfo | null>(null);
  const [telegramError, setTelegramError] = useState<string | null>(null);
  const telegramOffsetRef = useRef<number>(0);
  const [copilotMessages, setCopilotMessages] = useState<CopilotChatMessage[]>(() => [
    {
      id: 'msg-welcome-1',
      sender: 'BOT',
      text:
        '👋 **¡Hola! Soy el Copiloto IA & Bot de Telegram de TurnoSmart.**\n' +
        'Puedo responderte al instante quiénes trabajan hoy, buscar y asignar reemplazos S.O.S. legales, acomodar los horarios del mes sin infracciones o reportar el estado de tránsito y taller.\n\n' +
        '¿Qué necesitas hacer ahora?',
      timestamp: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      suggestedButtons: [
        { label: '📋 ¿A quién le toca ir hoy (Día 10)?', promptToSend: '¿A quién le toca ir hoy día 10?' },
        { label: '🚨 Faltó Benítez hoy, buscar S.O.S.', promptToSend: 'Faltó Benítez el día 10, buscame reemplazo' },
        { label: '✨ Acomodame estos horarios', promptToSend: 'Acomodame estos horarios sin infracciones' },
        { label: '📊 Dame el parte diario', promptToSend: 'Dame el parte diario' },
      ],
    },
  ]);

  // Usuario simulado actual
  const [currentUserId, setCurrentUserId] = useState<string>(() => storageService.getCurrentUserId());
  const currentUser = useMemo(() => {
    return employees.find((e) => e.id === currentUserId) || employees[0];
  }, [employees, currentUserId]);

  const selectedEmployee360 = useMemo(() => {
    if (!selectedEmployee360Id) return null;
    return employees.find((e) => e.id === selectedEmployee360Id) || null;
  }, [employees, selectedEmployee360Id]);

  // Navegación de pestañas
  const [activeTab, setActiveTab] = useState<NavTabId>(
    currentUser.role === 'SUPER_ADMIN' ? 'matrix' : 'portal'
  );

  // Modales y Toast
  const [isAIOptimizerOpen, setIsAIOptimizerOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [toastNotification, setToastNotification] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const missionTimerRef = useRef<number | null>(null);

  // Estado del Tutorial Interactivo estilo Videojuego
  const [tutorialProgress, setTutorialProgress] = useState<TutorialProgress>(() =>
    storageService.getTutorialState()
  );
  const [tutorialPhase, setTutorialPhase] = useState<'idle' | 'briefing' | 'active' | 'victory'>(() =>
    storageService.getTutorialState().completed ? 'idle' : 'briefing'
  );
  const [missionIndex, setMissionIndex] = useState<number>(0);
  const [isTutorialReplay, setIsTutorialReplay] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastNotification(msg);
    setActivityLog((prev) => {
      const next = [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          message: msg,
          timestamp: new Date().toLocaleTimeString('es-AR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
        ...prev.slice(0, 149),
      ];
      window.setTimeout(() => storageService.saveActivityLog(next), 0);
      return next;
    });
    toastTimerRef.current = window.setTimeout(() => {
      setToastNotification(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    if (tutorialPhase === 'active') {
      document.body.dataset.tutorialActive = 'true';
    } else {
      delete document.body.dataset.tutorialActive;
    }
    return () => {
      delete document.body.dataset.tutorialActive;
    };
  }, [tutorialPhase]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (missionTimerRef.current) window.clearTimeout(missionTimerRef.current);
    };
  }, []);

  // Cada vez que cambie de rol, sincronizar pestaña por defecto (permitiendo 'fleet' en ambos roles)
  useEffect(() => {
    if (currentUser.role === 'OPERATIVO' && activeTab !== 'portal' && activeTab !== 'fleet') {
      setActiveTab('portal');
    } else if (currentUser.role === 'SUPER_ADMIN' && activeTab === 'portal') {
      setActiveTab('matrix');
    }
  }, [currentUser, activeTab]);

  // Asegurar contexto gerencial y solicitud pendiente de práctica cuando el tutorial inicia o avanza
  const prepareTutorialContext = useCallback(
    (targetMissionIdx: number) => {
      const targetMission = TUTORIAL_MISSIONS[targetMissionIdx];
      if (!targetMission) return;

      const superAdmin = employees.find((e) => e.role === 'SUPER_ADMIN');
      if (superAdmin && currentUserId !== superAdmin.id) {
        setCurrentUserId(superAdmin.id);
        storageService.saveCurrentUserId(superAdmin.id);
      }

      if (targetMission.id === 'matrix_edit') {
        setActiveTab('matrix');
      }

      if (targetMission.id === 'requests_resolve') {
        const hasPending = suggestions.some((s) => s.estado === 'PENDIENTE');
        if (!hasPending) {
          const practiceReq: SuggestionRequest = {
            id: `sug-tut-${Date.now()}`,
            usuarioId: 'emp-chof-1',
            usuarioNombre: 'Carlos Benítez',
            puesto: 'CHOFER',
            dia: 12,
            mes: currentMonth,
            anio: currentYear,
            tipo: 'PEDIDO_FRANCO',
            turnoActual: 'M',
            turnoDeseado: 'F',
            motivo: 'Solicitud de práctica del Tutorial: renovación de carnet profesional.',
            estado: 'PENDIENTE',
            fechaCreacion: new Date().toISOString(),
          };
          const nextSugs = [practiceReq, ...suggestions];
          setSuggestions(nextSugs);
          storageService.saveSuggestions(nextSugs);
        }
      }
    },
    [employees, currentUserId, suggestions, currentMonth, currentYear]
  );

  // Completar una misión activa del tutorial
  const completeMission = useCallback(
    (missionId: TutorialMissionId, delayMs: number = 350) => {
      if (tutorialPhase !== 'active') return;
      const currentMission = TUTORIAL_MISSIONS[missionIndex];
      if (!currentMission || currentMission.id !== missionId) return;

      if (missionTimerRef.current) {
        window.clearTimeout(missionTimerRef.current);
      }

      const nextCompleted = tutorialProgress.completedMissions.includes(missionId)
        ? tutorialProgress.completedMissions
        : [...tutorialProgress.completedMissions, missionId];
      const nextXp = TUTORIAL_MISSIONS.filter((m) => nextCompleted.includes(m.id)).reduce(
        (sum, m) => sum + m.xp,
        0
      );

      showToast(`🎯 ¡Misión ${currentMission.number} superada! +${currentMission.xp} XP`);

      const nextIndex = missionIndex + 1;
      const isFinalMission = nextIndex >= TUTORIAL_MISSIONS.length;

      const updatedProgress: TutorialProgress = {
        completed: tutorialProgress.completed || isFinalMission,
        xp: Math.max(tutorialProgress.xp, nextXp),
        completedMissions: nextCompleted,
      };
      setTutorialProgress(updatedProgress);
      storageService.saveTutorialState(updatedProgress);

      missionTimerRef.current = window.setTimeout(() => {
        if (isFinalMission) {
          setTutorialPhase('victory');
          try {
            confetti({
              particleCount: 110,
              spread: 80,
              origin: { y: 0.55 },
            });
          } catch {
            // Ignorar si confetti no está disponible en entorno headless
          }
        } else {
          prepareTutorialContext(nextIndex);
          setMissionIndex(nextIndex);
        }
        missionTimerRef.current = null;
      }, delayMs);
    },
    [tutorialPhase, missionIndex, tutorialProgress, showToast, prepareTutorialContext]
  );

  // Auto-completar misiones de navegación y herramientas en cuanto el usuario las abre
  useEffect(() => {
    if (tutorialPhase !== 'active') return;
    if (activeTab === 'audit') completeMission('audit_view', 550);
    else if (activeTab === 'fleet') completeMission('fleet_view', 550);
    else if (activeTab === 'staff') completeMission('staff_view', 550);
    else if (activeTab === 'reports') completeMission('reports_view', 550);
  }, [tutorialPhase, activeTab, completeMission]);

  useEffect(() => {
    if (tutorialPhase === 'active' && isTelegramCopilotOpen) {
      completeMission('copilot_view', 550);
    }
  }, [tutorialPhase, isTelegramCopilotOpen, completeMission]);

  const handleOpenTutorial = () => {
    setIsAIOptimizerOpen(false);
    setIsApiKeyModalOpen(false);
    setIsTutorialReplay(tutorialProgress.completed);
    setMissionIndex(0);
    setTutorialPhase('briefing');
  };

  const handleStartMissions = () => {
    const superAdmin = employees.find((e) => e.role === 'SUPER_ADMIN');
    if (superAdmin) {
      setCurrentUserId(superAdmin.id);
      storageService.saveCurrentUserId(superAdmin.id);
    }
    setActiveTab('matrix');
    setMissionIndex(0);
    const resetProgress: TutorialProgress = {
      completed: tutorialProgress.completed,
      xp: tutorialProgress.completed ? tutorialProgress.xp : 0,
      completedMissions: [],
    };
    setTutorialProgress(resetProgress);
    setTutorialPhase('active');
  };

  const handleFinishTutorialVictory = (resetDemo?: boolean) => {
    const finalProgress: TutorialProgress = {
      completed: true,
      xp: TUTORIAL_MISSIONS.reduce((sum, m) => sum + m.xp, 0),
      completedMissions: TUTORIAL_MISSIONS.map((m) => m.id),
    };
    setTutorialProgress(finalProgress);
    storageService.saveTutorialState(finalProgress);
    setTutorialPhase('idle');
    setIsTutorialReplay(false);

    if (resetDemo) {
      storageService.resetAllData();
      setEmployees(storageService.getEmployees());
      setCurrentYear(2026);
      setCurrentMonth(11);
      setRoster(storageService.getRoster(2026, 11));
      setSuggestions(storageService.getSuggestions());
      setRequirements(storageService.getRequirements());
      setActiveTab('matrix');
      showToast('Entrenamiento completado. Datos demo iniciales restaurados.');
    } else {
      setActiveTab('matrix');
      showToast('🏆 ¡Sistema desbloqueado! Bienvenido a TurnoSmart Enterprise.');
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      showToast(next === 'dark' ? '🌙 Modo Noche (Oscuro) activado' : '☀️ Modo Día (Claro) activado');
      return next;
    });
    completeMission('theme', 500);
  };

  const handleSetTheme = (newTheme: ThemeMode) => {
    if (newTheme === theme) {
      if (tutorialPhase === 'active' && TUTORIAL_MISSIONS[missionIndex]?.id === 'theme') {
        showToast('💡 Haz clic en el otro modo ("Noche") para probar el contraste.');
      }
      return;
    }
    setTheme(newTheme);
    showToast(newTheme === 'dark' ? '🌙 Modo Noche (Oscuro) activado' : '☀️ Modo Día (Claro) activado');
    completeMission('theme', 500);
  };

  // Navegación multimes dinámica con persistencia independiente
  const handleChangeMonth = (newYear: number, newMonth: number) => {
    setCurrentYear(newYear);
    setCurrentMonth(newMonth);
    clearHistory();
    const nextRoster = storageService.getRoster(newYear, newMonth);
    setRoster(nextRoster);
    showToast(`Diagrama de ${MONTH_NAMES[newMonth - 1]} ${newYear} cargado.`);
  };

  const previousMonthTail = useMemo(
    () => storageService.getPreviousMonthTail(currentYear, currentMonth),
    [currentYear, currentMonth]
  );

  // Auditoría en tiempo real del diagrama mensual completo (incluye transición desde mes anterior si existe)
  const auditSummary = useMemo(() => {
    return auditEntireRoster(employees, roster, previousMonthTail);
  }, [employees, roster, previousMonthTail]);

  const handleConfirmRosterRead = useCallback(
    (employeeId: string) => {
      const nowIso = new Date().toISOString();
      const updatedRoster: MonthlyRoster = {
        ...roster,
        confirmacionesLectura: {
          ...(roster.confirmacionesLectura || {}),
          [employeeId]: nowIso,
        },
        updatedAt: nowIso,
      };
      setRoster(updatedRoster);
      storageService.saveRoster(updatedRoster);
      const emp = employees.find((e) => e.id === employeeId);
      showToast(
        `✅ ${emp ? `${emp.nombre} ${emp.apellido}` : 'Trabajador'} confirmó lectura del diagrama de ${MONTH_NAMES[roster.mes - 1]}.`
      );
    },
    [roster, employees, showToast]
  );

  const { undoStack, redoStack, pushUndoSnapshot, clearHistory, handleUndo, handleRedo } =
    useRosterHistory({
      roster,
      setRoster,
      onToast: showToast,
    });

  // Sincronización en tiempo real con Firebase Firestore (solo si VITE_FIREBASE_* está configurado)
  useEffect(() => {
    if (!cloudSyncService.isEnabled()) return;
    const unsubEmp = cloudSyncService.subscribeEmployees((list) => setEmployees(list));
    const unsubRoster = cloudSyncService.subscribeRoster(currentYear, currentMonth, (r) =>
      setRoster(r)
    );
    const unsubFleet = cloudSyncService.subscribeFleetUnits((units) => setFleetUnits(units));
    const unsubInc = cloudSyncService.subscribeIncidents((inc) => setIncidents(inc));
    const unsubSug = cloudSyncService.subscribeSuggestions((sugs) => setSuggestions(sugs));
    return () => {
      unsubEmp();
      unsubRoster();
      unsubFleet();
      unsubInc();
      unsubSug();
    };
  }, [currentYear, currentMonth]);

  // Atajo global de teclado: Ctrl+K (Buscador Global)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Actualización individual de celda en la matriz
  const handleUpdateShift = (employeeId: string, day: number, newShift: ShiftCode) => {
    const currentShift = roster.asignaciones[employeeId]?.[day];
    if (currentShift === newShift) return;

    pushUndoSnapshot(roster.asignaciones);
    setRoster((prev) => {
      const nextAsignaciones = {
        ...prev.asignaciones,
        [employeeId]: {
          ...(prev.asignaciones[employeeId] || {}),
          [day]: newShift,
        },
      };

      const updatedRoster: MonthlyRoster = {
        ...prev,
        asignaciones: nextAsignaciones,
        updatedAt: new Date().toISOString(),
      };

      storageService.saveRoster(updatedRoster);
      return updatedRoster;
    });
    completeMission('matrix_edit', 450);
  };

  // Actualización en lote (por ejemplo plantillas de francos o IA)
  const handleBulkUpdate = (newAssignments: MonthlyRoster['asignaciones']) => {
    pushUndoSnapshot(roster.asignaciones);
    setRoster((prev) => {
      const updatedRoster: MonthlyRoster = {
        ...prev,
        asignaciones: newAssignments,
        updatedAt: new Date().toISOString(),
      };
      storageService.saveRoster(updatedRoster);
      showToast('Diagrama actualizado con plantilla rápida');
      return updatedRoster;
    });
  };

  // Aplicación del resultado de la IA
  const handleApplyOptimization = (newAssignments: MonthlyRoster['asignaciones']) => {
    pushUndoSnapshot(roster.asignaciones);
    setRoster((prev) => {
      const updatedRoster: MonthlyRoster = {
        ...prev,
        estado: 'OPTIMIZADO_IA',
        asignaciones: newAssignments,
        updatedAt: new Date().toISOString(),
      };
      storageService.saveRoster(updatedRoster);
      showToast('¡Diagrama optimizado con IA aplicado con éxito! Cumplimiento legal 100%');
      return updatedRoster;
    });
    completeMission('ai_optimize', 550);
  };

  // Aprobación de solicitudes respetando mes/año exacto de la solicitud
  const handleApproveRequest = (requestId: string) => {
    const sug = suggestions.find((s) => s.id === requestId);
    if (!sug) return;

    const updatedSuggestions = suggestions.map((s) =>
      s.id === requestId ? { ...s, estado: 'APROBADA' as const } : s
    );
    setSuggestions(updatedSuggestions);
    storageService.saveSuggestions(updatedSuggestions);

    const isActivePeriod = sug.anio === roster.anio && sug.mes === roster.mes;

    const applyToRosterObj = (baseRoster: MonthlyRoster): MonthlyRoster => {
      if (sug.tipo === 'PERMUTA_1_A_1' && sug.companeroId && sug.turnoDeseado) {
        const currentShiftUser = baseRoster.asignaciones[sug.usuarioId]?.[sug.dia] || sug.turnoActual;
        const currentShiftCoworker = baseRoster.asignaciones[sug.companeroId]?.[sug.dia] || sug.turnoDeseado;

        return {
          ...baseRoster,
          asignaciones: {
            ...baseRoster.asignaciones,
            [sug.usuarioId]: {
              ...(baseRoster.asignaciones[sug.usuarioId] || {}),
              [sug.dia]: currentShiftCoworker,
            },
            [sug.companeroId]: {
              ...(baseRoster.asignaciones[sug.companeroId] || {}),
              [sug.dia]: currentShiftUser,
            },
          },
          updatedAt: new Date().toISOString(),
        };
      }

      if (sug.turnoDeseado) {
        return {
          ...baseRoster,
          asignaciones: {
            ...baseRoster.asignaciones,
            [sug.usuarioId]: {
              ...(baseRoster.asignaciones[sug.usuarioId] || {}),
              [sug.dia]: sug.turnoDeseado,
            },
          },
          updatedAt: new Date().toISOString(),
        };
      }

      return baseRoster;
    };

    if (sug.tipo === 'PERMUTA_1_A_1' && sug.companeroId && sug.turnoDeseado) {
      if (isActivePeriod) {
        setRoster((prev) => {
          const updated = applyToRosterObj(prev);
          storageService.saveRoster(updated);
          return updated;
        });
      } else {
        const targetRoster = storageService.getRoster(sug.anio, sug.mes);
        storageService.saveRoster(applyToRosterObj(targetRoster));
      }
      showToast(`✅ Permuta 1 a 1 entre ${sug.usuarioNombre} y ${sug.companeroNombre} aprobada (${MONTH_NAMES[sug.mes - 1]}).`);
    } else if (sug.turnoDeseado) {
      if (isActivePeriod) {
        setRoster((prev) => {
          const updated = applyToRosterObj(prev);
          storageService.saveRoster(updated);
          return updated;
        });
      } else {
        const targetRoster = storageService.getRoster(sug.anio, sug.mes);
        storageService.saveRoster(applyToRosterObj(targetRoster));
      }
      showToast(`✅ Solicitud de ${sug.usuarioNombre} aprobada e impactada en ${MONTH_NAMES[sug.mes - 1]}.`);
    } else {
      showToast(`✅ Observación de ${sug.usuarioNombre} marcada como aprobada.`);
    }

    completeMission('requests_resolve', 450);
  };

  // Rechazo de solicitud
  const handleRejectRequest = (requestId: string, reason?: string) => {
    const updatedSuggestions = suggestions.map((s) =>
      s.id === requestId
        ? { ...s, estado: 'RECHAZADA' as const, ...(reason ? { respuestaAdmin: reason } : {}) }
        : s
    );
    setSuggestions(updatedSuggestions);
    storageService.saveSuggestions(updatedSuggestions);
    showToast('Solicitud rechazada');
    completeMission('requests_resolve', 450);
  };

  // Aceptar / Homologar Perfil de Chofer, Mecánico o Inspector
  const handleApproveProfile = (employeeId: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return;

    const nextEmployees = employees.map((e) =>
      e.id === employeeId
        ? {
            ...e,
            estadoPerfil: 'APROBADO' as const,
            activo: true,
            motivoRechazo: undefined,
          }
        : e
    );
    setEmployees(nextEmployees);
    storageService.saveEmployees(nextEmployees);

    // Si aún no tiene turnos asignados en el mes, generarle un esquema base 6x1
    setRoster((prev) => {
      if (!prev.asignaciones[employeeId]) {
        const daysInMonth = getDaysInMonth(prev.anio, prev.mes);
        const empShifts: Record<number, ShiftCode> = {};
        for (let d = 1; d <= daysInMonth; d++) {
          if (d % 6 === 0) {
            empShifts[d] = 'F';
          } else {
            empShifts[d] = emp.preferenciaTurno === 'ROTATIVO' ? 'M' : emp.preferenciaTurno;
          }
        }
        const updatedRoster: MonthlyRoster = {
          ...prev,
          asignaciones: {
            ...prev.asignaciones,
            [employeeId]: empShifts,
          },
        };
        storageService.saveRoster(updatedRoster);
        return updatedRoster;
      }
      return prev;
    });

    showToast(`✅ Perfil de ${emp.nombre} ${emp.apellido} (${emp.puesto}) APROBADO e incorporado al diagrama.`);
  };

  // Denegar / Suspender Perfil de Chofer, Mecánico o Inspector
  const handleDenyProfile = (employeeId: string, reason: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return;

    const nextEmployees = employees.map((e) =>
      e.id === employeeId
        ? {
            ...e,
            estadoPerfil: 'DENEGADO' as const,
            activo: false,
            motivoRechazo: reason,
          }
        : e
    );
    setEmployees(nextEmployees);
    storageService.saveEmployees(nextEmployees);

    showToast(`❌ Perfil de ${emp.nombre} ${emp.apellido} DENEGADO. Motivo: ${reason}`);
  };

  // Alta de solicitud por el empleado
  const handleSubmitRequest = (newReq: SuggestionRequest) => {
    const next = [newReq, ...suggestions];
    setSuggestions(next);
    storageService.saveSuggestions(next);
    showToast('Tu solicitud ha sido enviada a Gerencia de Operaciones.');
  };

  // Actualización de datos de empleado
  const handleUpdateEmployee = (updatedEmp: Employee) => {
    const next = employees.map((e) => (e.id === updatedEmp.id ? updatedEmp : e));
    setEmployees(next);
    storageService.saveEmployees(next);
    showToast(`Datos de ${updatedEmp.nombre} actualizados.`);
  };

  // Alta de nuevo empleado
  const handleAddEmployee = (newEmp: Employee) => {
    const next = [...employees, newEmp];
    setEmployees(next);
    storageService.saveEmployees(next);

    // Si fue creado directamente como aprobado, generarle turnos
    if (newEmp.estadoPerfil === 'APROBADO') {
      const daysInMonth = getDaysInMonth(roster.anio, roster.mes);
      const empShifts: Record<number, ShiftCode> = {};
      for (let d = 1; d <= daysInMonth; d++) {
        if (d % 6 === 0) empShifts[d] = 'F';
        else empShifts[d] = newEmp.preferenciaTurno === 'ROTATIVO' ? 'M' : newEmp.preferenciaTurno;
      }
      const updatedRoster: MonthlyRoster = {
        ...roster,
        asignaciones: {
          ...roster.asignaciones,
          [newEmp.id]: empShifts,
        },
      };
      setRoster(updatedRoster);
      storageService.saveRoster(updatedRoster);
    }

    showToast(`Personal ${newEmp.nombre} ${newEmp.apellido} registrado (${newEmp.estadoPerfil}).`);
  };

  // Reset demo data
  const handleResetData = () => {
    if (window.confirm('¿Deseas reiniciar los datos a la versión inicial de prueba?')) {
      storageService.resetAllData();
      const freshEmployees = storageService.getEmployees();
      setCurrentYear(2026);
      setCurrentMonth(11);
      const freshRoster = storageService.getRoster(2026, 11);
      const freshSuggestions = storageService.getSuggestions();
      const freshRequirements = storageService.getRequirements();
      const freshFleetUnits = storageService.getFleetUnits();
      const freshIncidents = storageService.getMechanicalIncidents();

      setEmployees(freshEmployees);
      setRoster(freshRoster);
      setSuggestions(freshSuggestions);
      setRequirements(freshRequirements);
      setFleetUnits(freshFleetUnits);
      setIncidents(freshIncidents);
      clearHistory();
      showToast('Datos restaurados al estado de demostración.');
    }
  };

  // Borrar todos los datos de prueba para iniciar desde cero con datos reales
  const handleClearDemoData = () => {
    if (
      window.confirm(
        '¿Deseas borrar todos los empleados, turnos, solicitudes y órdenes de taller de prueba para comenzar desde cero con tus datos reales?\n\n(Podrás cargar tu propio Excel/CSV o registrar tu personal manualmente, y si lo necesitas podrás restaurar la demo en cualquier momento).'
      )
    ) {
      const { adminOnlyEmployees, emptyRoster, cleanFleetUnits } =
        storageService.clearDemoDataForProduction(currentYear, currentMonth);

      setEmployees(adminOnlyEmployees);
      if (adminOnlyEmployees[0]) {
        setCurrentUserId(adminOnlyEmployees[0].id);
      }
      setRoster(emptyRoster);
      setSuggestions([]);
      setIncidents([]);
      setFleetUnits(cleanFleetUnits);
      clearHistory();
      setSelectedEmployee360Id(null);
      setActiveTab('staff');

      showToast(
        '🚀 Datos de prueba eliminados. Base lista para importar tu Excel/CSV o registrar tu personal real.'
      );
    }
  };

  // Protocolo SOS 1-Click: Cubrir ausencia de último momento
  const handleApplyEmergencyReplacement = (
    absentEmployeeId: string,
    replacementEmployeeId: string,
    day: number,
    targetShift: ShiftCode
  ) => {
    const absentEmp = employees.find((e) => e.id === absentEmployeeId);
    const replacementEmp = employees.find((e) => e.id === replacementEmployeeId);
    if (!absentEmp || !replacementEmp) return;

    setRoster((prev) => {
      const updatedRoster: MonthlyRoster = {
        ...prev,
        asignaciones: {
          ...prev.asignaciones,
          [absentEmployeeId]: {
            ...(prev.asignaciones[absentEmployeeId] || {}),
            [day]: 'L', // Pasa a Licencia Justificada / Ausencia cubierta
          },
          [replacementEmployeeId]: {
            ...(prev.asignaciones[replacementEmployeeId] || {}),
            [day]: targetShift,
          },
        },
        updatedAt: new Date().toISOString(),
      };
      storageService.saveRoster(updatedRoster);
      return updatedRoster;
    });

    showToast(
      `🚨 S.O.S. Cubierto: ${replacementEmp.nombre} ${replacementEmp.apellido} cubre el ${SHIFTS[targetShift].label} del día ${day} (por ${absentEmp.nombre} ${absentEmp.apellido}).`
    );
  };

  // Actualizar flota
  const handleUpdateFleetUnits = (updatedUnits: FleetUnit[]) => {
    setFleetUnits(updatedUnits);
    storageService.saveFleetUnits(updatedUnits);
  };

  // Despachar unidad de reserva para cubrir un relevo demorado por tránsito
  const handleDispatchReserveUnit = (delayedUnitId: string, reserveUnitId: string) => {
    const delayed = fleetUnits.find((u) => u.id === delayedUnitId);
    const reserve = fleetUnits.find((u) => u.id === reserveUnitId);
    if (!delayed || !reserve) return;

    const updated = fleetUnits.map((u) => {
      if (u.id === delayedUnitId) {
        return {
          ...u,
          demoraMinutos: 0,
          duracionTransitoRealMin: u.duracionTeoricaMin,
          nivelCongestion: 'FLUIDO' as const,
          estadoUnidad: 'EN_SERVICIO' as const,
          tramoActual: `${u.cabeceraRelevo} (Relevo cubierto con ${reserve.interno})`,
        };
      }
      if (u.id === reserveUnitId) {
        return {
          ...u,
          estadoUnidad: 'EN_SERVICIO' as const,
          linea: delayed.linea,
          choferTurnoTId: delayed.choferTurnoTId,
          tramoActual: `En servicio activo cubriendo relevo de ${delayed.interno}`,
        };
      }
      return u;
    });

    setFleetUnits(updated);
    storageService.saveFleetUnits(updated);
    showToast(
      `🚍 ${reserve.interno} despachado a ${delayed.cabeceraRelevo}. Relevo de las ${delayed.horarioRelevoTeoricoM_T} hs garantizado sin demora.`
    );
  };

  // Crear nueva orden de taller / falla mecánica
  const handleCreateIncident = (newInc: MechanicalIncident) => {
    const nextIncidents = [newInc, ...incidents];
    setIncidents(nextIncidents);
    storageService.saveMechanicalIncidents(nextIncidents);

    if (newInc.prioridad === 'CRITICA_PARADA') {
      const updatedFleet = fleetUnits.map((u) =>
        u.id === newInc.unitId
          ? {
              ...u,
              estadoUnidad: 'EN_TALLER' as const,
              velocidadKmh: 0,
              demoraMinutos: 0,
              tramoActual: 'Taller Central Tafí Viejo (Ingreso por falla crítica)',
            }
          : u
      );
      setFleetUnits(updatedFleet);
      storageService.saveFleetUnits(updatedFleet);
    }

    showToast(
      `🔧 Orden de taller creada para ${newInc.interno} (${newInc.reportadoPorNombre}).`
    );
  };

  // Actualizar estado de orden de reparación en taller
  const handleUpdateIncidentStatus = (
    incidentId: string,
    newStatus: 'ABIERTA' | 'EN_REPARACION' | 'RESUELTA',
    mecanicoId?: string,
    notas?: string
  ) => {
    const targetInc = incidents.find((i) => i.id === incidentId);
    if (!targetInc) return;

    const mechanic = mecanicoId ? employees.find((e) => e.id === mecanicoId) : undefined;

    const nextIncidents = incidents.map((i) =>
      i.id === incidentId
        ? {
            ...i,
            estado: newStatus,
            ...(mechanic
              ? {
                  mecanicoAsignadoId: mechanic.id,
                  mecanicoAsignadoNombre: `${mechanic.nombre} ${mechanic.apellido}`,
                }
              : {}),
            ...(notas ? { notasMecanico: notas } : {}),
            ...(newStatus === 'RESUELTA' ? { fechaResolucion: new Date().toISOString() } : {}),
          }
        : i
    );
    setIncidents(nextIncidents);
    storageService.saveMechanicalIncidents(nextIncidents);

    if (newStatus === 'EN_REPARACION') {
      const nextFleet = fleetUnits.map((u) =>
        u.id === targetInc.unitId
          ? {
              ...u,
              estadoUnidad: 'EN_TALLER' as const,
              velocidadKmh: 0,
              demoraMinutos: 0,
              tramoActual: 'Taller Central (En fosa de reparación)',
            }
          : u
      );
      setFleetUnits(nextFleet);
      storageService.saveFleetUnits(nextFleet);
      showToast(`🔧 ${targetInc.interno} ingresado a fosa de reparación.`);
    } else if (newStatus === 'RESUELTA') {
      const nextFleet = fleetUnits.map((u) =>
        u.id === targetInc.unitId
          ? {
              ...u,
              estadoUnidad: 'EN_SERVICIO' as const,
              velocidadKmh: 42,
              demoraMinutos: 0,
              tramoActual: 'Alta mecánica confirmada • En servicio normal',
            }
          : u
      );
      setFleetUnits(nextFleet);
      storageService.saveFleetUnits(nextFleet);
      showToast(`✅ Alta mecánica otorgada a ${targetInc.interno}. Unidad devuelta a servicio.`);
    }
  };

  // Solicitar franco para renovación de documentación desde el Dashboard del Trabajador
  const handleRequestDocumentRenewalFranco = (docId: string, docTitle: string) => {
    // 1. Marcar documento como renovación en trámite
    const nextEmployees = employees.map((emp) => {
      if (emp.id !== currentUser.id) return emp;
      return {
        ...emp,
        documentacion: (emp.documentacion || []).map((d) =>
          d.id === docId ? { ...d, renovacionEnTramite: true } : d
        ),
      };
    });
    setEmployees(nextEmployees);
    storageService.saveEmployees(nextEmployees);

    // 2. Generar solicitud automática de Franco en el Buzón Gerencial
    const targetDay = 15;
    const currentShift = roster.asignaciones[currentUser.id]?.[targetDay] || 'M';
    const newReq: SuggestionRequest = {
      id: `sug-doc-${Date.now()}`,
      usuarioId: currentUser.id,
      usuarioNombre: `${currentUser.nombre} ${currentUser.apellido}`,
      puesto: currentUser.puesto,
      dia: targetDay,
      mes: roster.mes,
      anio: roster.anio,
      tipo: 'PEDIDO_FRANCO',
      turnoActual: currentShift,
      turnoDeseado: 'F',
      motivo: `Trámite de renovación obligatoria: ${docTitle}.`,
      estado: 'PENDIENTE',
      fechaCreacion: new Date().toISOString(),
    };
    const nextSugs = [newReq, ...suggestions];
    setSuggestions(nextSugs);
    storageService.saveSuggestions(nextSugs);

    showToast(`📋 Solicitud de franco para renovar "${docTitle}" enviada a Gerencia.`);
  };

  // Exportar Excel de forma asíncrona (Code-Splitting diferido)
  const handleExportExcel = async () => {
    showToast('Generando y descargando archivo Excel (.xlsx)...');
    try {
      await exportRosterToExcel(roster, employees);
    } catch (err) {
      console.error(err);
      showToast('Error al exportar Excel');
    }
  };

  // Aplicar importación masiva desde Excel (.xlsx/.xls) o CSV (.csv)
  const handleConfirmBulkImport = (preview: BulkImportPreviewResult) => {
    pushUndoSnapshot(roster.asignaciones);

    const { nextEmployees, nextAssignments } = applyBulkImportToState(
      preview,
      employees,
      roster.asignaciones,
      roster.anio,
      roster.mes
    );

    setEmployees(nextEmployees);
    storageService.saveEmployees(nextEmployees);

    const updatedRoster: MonthlyRoster = {
      ...roster,
      asignaciones: nextAssignments,
      updatedAt: new Date().toISOString(),
    };
    setRoster(updatedRoster);
    storageService.saveRoster(updatedRoster);

    showToast(
      `📥 Importación masiva aplicada: ${preview.newEmployeesCount} nuevos, ${preview.updatedEmployeesCount} actualizados y ${preview.totalShiftAssignmentsCount} turnos cargados.`
    );
  };

  // Asignar unidad fija a un chofer desde la Ficha 360°
  const handleAssignUnitToDriver = (
    unitId: string,
    shiftSlot: 'M' | 'T' | 'N',
    employeeId: string
  ) => {
    const updated = fleetUnits.map((u) => {
      if (u.id !== unitId) return u;
      return {
        ...u,
        ...(shiftSlot === 'M' ? { choferTurnoMId: employeeId } : {}),
        ...(shiftSlot === 'T' ? { choferTurnoTId: employeeId } : {}),
        ...(shiftSlot === 'N' ? { choferTurnoNId: employeeId } : {}),
      };
    });
    setFleetUnits(updated);
    storageService.saveFleetUnits(updated);
    const unit = fleetUnits.find((u) => u.id === unitId);
    const emp = employees.find((e) => e.id === employeeId);
    if (unit && emp) {
      showToast(`🚍 ${unit.interno} vinculado a ${emp.nombre} ${emp.apellido} (Turno ${shiftSlot}).`);
    }
  };

  // Ejecutar acciones reales disparadas por el Copiloto IA o desde el Bot de Telegram
  const executeCopilotAction = (action: CopilotAction) => {
    switch (action.type) {
      case 'UPDATE_SHIFT': {
        handleUpdateShift(action.employeeId, action.day, action.newShift);
        break;
      }
      case 'BULK_UPDATE_SHIFT': {
        pushUndoSnapshot(roster.asignaciones);
        setRoster((prev) => {
          const empAssigns = { ...(prev.asignaciones[action.employeeId] || {}) };
          for (let d = action.fromDay; d <= action.toDay; d++) {
            empAssigns[d] = action.newShift;
          }
          const updated: MonthlyRoster = {
            ...prev,
            asignaciones: {
              ...prev.asignaciones,
              [action.employeeId]: empAssigns,
            },
            updatedAt: new Date().toISOString(),
          };
          storageService.saveRoster(updated);
          return updated;
        });
        showToast(
          `🤖 Chat IA/Telegram: ${action.employeeName} asignado a ${action.newShift} (días ${action.fromDay} al ${action.toDay}).`
        );
        break;
      }
      case 'APPLY_SOS_REPLACEMENT': {
        pushUndoSnapshot(roster.asignaciones);
        handleApplyEmergencyReplacement(
          action.absentEmployeeId,
          action.replacementEmployeeId,
          action.day,
          action.targetShift
        );
        break;
      }
      case 'OPTIMIZE_ROSTER': {
        const solved = generateHeuristicRoster(
          employees,
          requirements,
          roster.anio,
          roster.mes
        );
        handleApplyOptimization(solved.assignments);
        break;
      }
      case 'DISPATCH_RESERVE_UNIT': {
        handleDispatchReserveUnit(action.delayedUnitId, action.reserveUnitId);
        break;
      }
      case 'RECALIBRATE_FLEET_TIMES': {
        const summary = compareHistoricalVsRealSchedules(fleetUnits, action.season);
        const recalibrated = recalibrateFleetTheoreticalTimes(fleetUnits, summary.comparisons);
        handleUpdateFleetUnits(recalibrated);
        break;
      }
      case 'CREATE_FRANCO_REQUEST': {
        handleSubmitRequest({
          id: `sug-tg-${Date.now()}`,
          usuarioId: action.employeeId,
          usuarioNombre: action.employeeName,
          puesto: action.puesto,
          dia: action.day,
          mes: roster.mes,
          anio: roster.anio,
          tipo: 'PEDIDO_FRANCO',
          turnoActual: action.currentShift,
          turnoDeseado: 'F',
          motivo: action.motivo,
          estado: 'PENDIENTE',
          fechaCreacion: new Date().toISOString(),
        });
        break;
      }
      case 'CREATE_WORKSHOP_INCIDENT': {
        handleCreateIncident({
          id: `inc-tg-${Date.now()}`,
          unitId: action.unitId,
          interno: action.interno,
          patente: action.patente,
          reportadoPorId: action.employeeId,
          reportadoPorNombre: action.employeeName,
          sistema: 'FRENOS_NEUMATICA',
          prioridad: 'ALTA_FIN_VUELTA',
          descripcion: action.descripcion,
          estado: 'ABIERTA',
          fechaReporte: new Date().toISOString(),
        });
        break;
      }
      case 'CREATE_EMPLOYEE': {
        handleAddEmployee(action.employee);
        break;
      }
      case 'UPDATE_EMPLOYEE': {
        handleUpdateEmployee(action.employee);
        break;
      }
      case 'RESOLVE_SUGGESTION': {
        if (action.decision === 'APROBADO') {
          handleApproveRequest(action.suggestionId);
        } else {
          handleRejectRequest(action.suggestionId);
        }
        break;
      }
      case 'ASSIGN_UNIT_DRIVER': {
        handleAssignUnitToDriver(action.unitId, action.shiftSlot, action.employeeId);
        break;
      }
      case 'UNDO_LAST_CHANGE': {
        handleUndo();
        break;
      }
    }
  };

  // Procesar un mensaje enviado desde el Chat IA Web o recibido desde Telegram
  const handleSendCopilotMessage = async (
    text: string,
    viaTelegram?: { chatId: number; senderLabel: string }
  ) => {
    const nowTime = new Date().toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: CopilotChatMessage = {
      id: `msg-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: 'USER',
      senderLabel: viaTelegram?.senderLabel,
      viaTelegram: Boolean(viaTelegram),
      text,
      timestamp: nowTime,
    };

    setCopilotMessages((prev) => [...prev, userMsg]);
    setIsCopilotProcessing(true);

    try {
      const response = await processCopilotMessage(text, {
        employees,
        roster,
        requirements,
        fleetUnits,
        incidents,
        suggestions,
        currentUser,
        currentDay: copilotReferenceDay,
        canUndo: undoStack.length > 0,
      });

      if (response.executedAction) {
        executeCopilotAction(response.executedAction);
      }

      const botMsg: CopilotChatMessage = {
        id: `msg-b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'BOT',
        viaTelegram: Boolean(viaTelegram),
        text: response.replyText,
        timestamp: new Date().toLocaleTimeString('es-AR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        executedAction: response.executedAction,
        suggestedButtons: response.suggestedButtons,
      };

      setCopilotMessages((prev) => [...prev, botMsg]);

      if (viaTelegram && telegramToken) {
        await sendTelegramReply(telegramToken, viaTelegram.chatId, response.replyText);
      }
    } finally {
      setIsCopilotProcessing(false);
    }
  };

  // Conectar un Bot real de Telegram (@BotFather)
  const handleConnectTelegram = async (token: string) => {
    setTelegramError(null);
    try {
      const info = await verifyTelegramBotToken(token);
      setTelegramToken(token);
      storageService.saveTelegramBotToken(token);
      setTelegramBotInfo(info);
      setIsTelegramLive(true);
      showToast(`📲 Bot de Telegram @${info.username} conectado en vivo.`);
    } catch (err: any) {
      setTelegramError(err?.message || 'No se pudo validar el Token con Telegram.');
      setIsTelegramLive(false);
    }
  };

  const handleDisconnectTelegram = () => {
    setIsTelegramLive(false);
    setTelegramBotInfo(null);
    showToast('Puente de Telegram desconectado.');
  };

  // Bucle Long-Polling para escuchar mensajes entrantes desde la app de Telegram en tiempo real
  const latestTelegramHandlerRef = useRef(handleSendCopilotMessage);
  latestTelegramHandlerRef.current = handleSendCopilotMessage;

  useEffect(() => {
    if (!isTelegramLive || !telegramToken) return;
    let cancelled = false;

    const timer = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const incoming = await pollTelegramUpdates(telegramToken, telegramOffsetRef.current);
        for (const msg of incoming) {
          telegramOffsetRef.current = Math.max(telegramOffsetRef.current, msg.updateId + 1);
          await latestTelegramHandlerRef.current(msg.text, {
            chatId: msg.chatId,
            senderLabel: msg.senderUsername ? `@${msg.senderUsername}` : msg.senderName,
          });
        }
      } catch (err) {
        console.warn('Error en polling de Telegram:', err);
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isTelegramLive, telegramToken]);

  const pendingRequestsCount = suggestions.filter((s) => s.estado === 'PENDIENTE').length;
  const pendingProfilesCount = employees.filter(
    (e) => e.role === 'OPERATIVO' && e.estadoPerfil === 'PENDIENTE'
  ).length;
  const delayedUnitsCount = fleetUnits.filter(
    (u) => u.demoraMinutos >= 10 && u.estadoUnidad !== 'EN_TALLER'
  ).length;
  const openIncidentsCount = incidents.filter((i) => i.estado !== 'RESUELTA').length;
  const employeesWithDocAlertsCount = employees
    .filter((e) => e.role === 'OPERATIVO' && e.activo)
    .filter((emp) => getEmployeeDocumentSummary(emp).worstState !== 'VIGENTE').length;
  const totalNotificationsCount =
    delayedUnitsCount +
    employeesWithDocAlertsCount +
    openIncidentsCount +
    pendingRequestsCount +
    (auditSummary.totalViolations > 0 ? 1 : 0);

  const currentUserDocSummary = getEmployeeDocumentSummary(currentUser);
  const urgentDocsCountForCurrentUser =
    currentUserDocSummary.expiredCount + currentUserDocSummary.expiringSoonCount;

  return (
    <div className="min-h-screen bg-[#f4f7fb] bg-[radial-gradient(ellipse_90%_45%_at_50%_-10%,rgba(14,165,233,0.08),transparent)] dark:bg-slate-950 dark:bg-none text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-300 w-full overflow-x-hidden">
      {/* Barra de Navegación Principal */}
      <Navbar
        currentUser={currentUser}
        employees={employees}
        onSelectUser={(u) => {
          setCurrentUserId(u.id);
          storageService.saveCurrentUserId(u.id);
        }}
        auditSummary={auditSummary}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAIOptimizer={() => setIsAIOptimizerOpen(true)}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenTelegramCopilot={() => setIsTelegramCopilotOpen(true)}
        isTelegramLive={isTelegramLive}
        totalNotificationsCount={totalNotificationsCount}
        onResetData={handleResetData}
        onClearDemoData={handleClearDemoData}
        onExportExcel={handleExportExcel}
        pendingRequestsCount={pendingRequestsCount}
        pendingProfilesCount={pendingProfilesCount}
        delayedUnitsCount={delayedUnitsCount}
        urgentDocsCountForCurrentUser={urgentDocsCountForCurrentUser}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSetTheme={handleSetTheme}
        currentYear={currentYear}
        currentMonth={currentMonth}
        onChangeMonth={handleChangeMonth}
        tutorialCompleted={tutorialProgress.completed}
        tutorialXp={tutorialProgress.xp}
        onStartTutorial={handleOpenTutorial}
      />

      {/* Notificación Toast flotante */}
      {toastNotification && (
        <div className="fixed bottom-16 md:bottom-6 right-4 left-4 sm:left-auto sm:right-6 max-w-md z-[75] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-800 dark:text-sky-100 font-semibold text-xs px-4 py-3 rounded-2xl shadow-popover dark:shadow-xl border border-sky-200/90 dark:border-sky-500/40 flex items-center gap-2.5 animate-toast-in">
          <span className="w-2 h-2 rounded-full bg-sky-500 flex-shrink-0 animate-pulse" />
          <span>{toastNotification}</span>
        </div>
      )}

      {/* Contenido Principal según Pestaña Activa (con padding inferior en móvil para la Bottom Bar) */}
      <main className="flex-1 max-w-[1920px] w-full mx-auto p-3 pb-20 md:pb-6 sm:p-5 lg:p-6 xl:p-8">
        <div key={activeTab} className="animate-tab-enter">
          {activeTab === 'matrix' && (
            <ShiftMatrix
              roster={roster}
              employees={employees}
              requirements={requirements}
              fleetUnits={fleetUnits}
              onUpdateShift={handleUpdateShift}
              onBulkUpdate={handleBulkUpdate}
              onApplyEmergencyReplacement={(absId, repId, day, sh) => {
                pushUndoSnapshot(roster.asignaciones);
                handleApplyEmergencyReplacement(absId, repId, day, sh);
              }}
              onSelectEmployee360={(emp) => setSelectedEmployee360Id(emp.id)}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              undoCount={undoStack.length}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onOpenAIOptimizer={() => setIsAIOptimizerOpen(true)}
              onExportExcel={handleExportExcel}
              onOpenBulkImport={() => setIsBulkImportOpen(true)}
              onClearDemoData={handleClearDemoData}
              onResetData={handleResetData}
              onNavigateToStaff={() => setActiveTab('staff')}
            />
          )}

          <Suspense
            fallback={
              <div className="py-16 text-center text-xs font-semibold text-slate-400">
                Cargando módulo operativo...
              </div>
            }
          >
            {activeTab === 'fleet' && (
              <FleetTrafficPanel
                fleetUnits={fleetUnits}
                incidents={incidents}
                employees={employees}
                googleMapsApiKey={googleMapsApiKey}
                onUpdateFleetUnits={handleUpdateFleetUnits}
                onDispatchReserveUnit={handleDispatchReserveUnit}
                onCreateIncident={handleCreateIncident}
                onUpdateIncidentStatus={handleUpdateIncidentStatus}
                onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
              />
            )}

            {activeTab === 'portal' && (
              <EmployeePortal
                currentUser={currentUser}
                employees={employees}
                roster={roster}
                suggestions={suggestions}
                fleetUnits={fleetUnits}
                incidents={incidents}
                onSubmitRequest={handleSubmitRequest}
                onCreateIncident={handleCreateIncident}
                onUpdateIncidentStatus={handleUpdateIncidentStatus}
                onRequestDocumentRenewalFranco={handleRequestDocumentRenewalFranco}
                onUpdateEmployee={handleUpdateEmployee}
                onConfirmRosterRead={handleConfirmRosterRead}
              />
            )}

            {activeTab === 'requests' && (
              <RequestsManager
                suggestions={suggestions}
                onApproveRequest={handleApproveRequest}
                onRejectRequest={handleRejectRequest}
                roster={roster}
              />
            )}

            {activeTab === 'audit' && (
              <LegalAuditPanel
                auditSummary={auditSummary}
                roster={roster}
                onOpenAIOptimizer={() => setIsAIOptimizerOpen(true)}
              />
            )}

            {activeTab === 'staff' && (
              <StaffManager
                employees={employees}
                onUpdateEmployee={handleUpdateEmployee}
                onAddEmployee={handleAddEmployee}
                onApproveProfile={handleApproveProfile}
                onDenyProfile={handleDenyProfile}
                onOpenBulkImport={() => setIsBulkImportOpen(true)}
                onClearDemoData={handleClearDemoData}
                onResetData={handleResetData}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsDashboard
                employees={employees}
                roster={roster}
                auditSummary={auditSummary}
                fleetUnits={fleetUnits}
                incidents={incidents}
                suggestions={suggestions}
                onShowToast={showToast}
              />
            )}
          </Suspense>
        </div>
      </main>

      {/* Botón Flotante (FAB) Copiloto IA & Telegram Bot */}
      {!isTelegramCopilotOpen && (
        <button
          type="button"
          onClick={() => setIsTelegramCopilotOpen(true)}
          title="Abrir Chat Copiloto IA y Bot de Telegram"
          className="no-print fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-[52] flex items-center gap-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-[#0088cc] via-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-extrabold text-xs shadow-lg shadow-sky-600/30 hover:shadow-xl hover:-translate-y-0.5 transition-all active:scale-95"
        >
          <Send className="w-4 h-4 -rotate-12" />
          <span>Chat IA / Telegram</span>
          <span
            className={`w-2 h-2 rounded-full ${
              isTelegramLive ? 'bg-emerald-300 animate-ping' : 'bg-sky-200'
            }`}
          />
        </button>
      )}

      {/* Drawer Lateral: Copiloto IA Operativo & Puente en Vivo con Telegram Bot */}
      {isTelegramCopilotOpen && (
        <Suspense fallback={null}>
          <TelegramCopilotDrawer
            isOpen={isTelegramCopilotOpen}
            onClose={() => setIsTelegramCopilotOpen(false)}
            currentUser={currentUser}
            year={currentYear}
            month={currentMonth}
            daysInMonth={getDaysInMonth(currentYear, currentMonth)}
            referenceDay={copilotReferenceDay}
            onChangeReferenceDay={setCopilotReferenceDay}
            messages={copilotMessages}
            isProcessing={isCopilotProcessing}
            onSendMessage={(txt) => handleSendCopilotMessage(txt)}
            onClearChat={() =>
              setCopilotMessages((prev) => (prev.length > 0 ? [prev[0]] : []))
            }
            telegramToken={telegramToken}
            isTelegramLive={isTelegramLive}
            telegramBotInfo={telegramBotInfo}
            telegramError={telegramError}
            onConnectTelegram={handleConnectTelegram}
            onDisconnectTelegram={handleDisconnectTelegram}
          />
        </Suspense>
      )}

      {/* Inspector Lateral Deslizante: Ficha 360° del Empleado */}
      {selectedEmployee360 && (
        <Suspense fallback={null}>
          <EmployeeDrawer360
            employee={selectedEmployee360}
            onClose={() => setSelectedEmployee360Id(null)}
            roster={roster}
            fleetUnits={fleetUnits}
            onUpdateEmployee={handleUpdateEmployee}
            onUpdateShift={handleUpdateShift}
            onAssignUnitToDriver={handleAssignUnitToDriver}
          />
        </Suspense>
      )}

      {/* Modal de Importación Masiva desde Excel (.xlsx/.xls) o CSV (.csv) */}
      {isBulkImportOpen && (
        <Suspense fallback={null}>
          <BulkImportModal
            isOpen={isBulkImportOpen}
            onClose={() => setIsBulkImportOpen(false)}
            existingEmployees={employees}
            year={currentYear}
            month={currentMonth}
            onConfirmImport={handleConfirmBulkImport}
          />
        </Suspense>
      )}

      {/* Buscador Global Instantáneo / Command Palette (Ctrl+K) */}
      {isCommandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            employees={employees}
            fleetUnits={fleetUnits}
            incidents={incidents}
            theme={theme}
            canUndo={undoStack.length > 0}
            onSelectEmployee360={(emp) => setSelectedEmployee360Id(emp.id)}
            onSwitchUserProfile={(emp) => {
              setCurrentUserId(emp.id);
              storageService.saveCurrentUserId(emp.id);
              setActiveTab('portal');
              showToast(`👤 Simulando sesión de ${emp.nombre} ${emp.apellido} (${emp.legajo}).`);
            }}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenAIOptimizer={() => setIsAIOptimizerOpen(true)}
            onExportExcel={handleExportExcel}
            onOpenBulkImport={() => setIsBulkImportOpen(true)}
            onToggleTheme={toggleTheme}
            onUndo={handleUndo}
            onStartTutorial={handleOpenTutorial}
          />
        </Suspense>
      )}

      {/* Centro de Notificaciones Unificado & Bitácora Operativa */}
      {isNotificationsOpen && (
        <Suspense fallback={null}>
          <NotificationCenterDrawer
            isOpen={isNotificationsOpen}
            onClose={() => setIsNotificationsOpen(false)}
            employees={employees}
            fleetUnits={fleetUnits}
            incidents={incidents}
            suggestions={suggestions}
            auditSummary={auditSummary}
            activityLog={activityLog}
            onClearActivityLog={() => {
              setActivityLog([]);
              storageService.saveActivityLog([]);
            }}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onSelectEmployee360={(emp) => setSelectedEmployee360Id(emp.id)}
          />
        </Suspense>
      )}

      {/* Modal de Optimización con IA */}
      {isAIOptimizerOpen && (
        <Suspense fallback={null}>
          <AIOptimizerModal
            isOpen={isAIOptimizerOpen}
            onClose={() => setIsAIOptimizerOpen(false)}
            employees={employees}
            requirements={requirements}
            onUpdateRequirements={(reqs) => {
              setRequirements(reqs);
              storageService.saveRequirements(reqs);
            }}
            roster={roster}
            onApplyOptimization={handleApplyOptimization}
          />
        </Suspense>
      )}

      {/* Modal de Claves API (Google Maps Platform & Gemini AI) */}
      {isApiKeyModalOpen && (
        <Suspense fallback={null}>
          <ApiKeyModal
            isOpen={isApiKeyModalOpen}
            onClose={() => setIsApiKeyModalOpen(false)}
            onKeySaved={(_geminiKey, gMapsKey) => {
              setGoogleMapsApiKey(gMapsKey || '');
              showToast('Configuración de claves API guardada.');
            }}
          />
        </Suspense>
      )}

      {/* Modal de Acceso a la Nube (Firebase Auth) */}
      {isLoginModalOpen && (
        <Suspense fallback={null}>
          <LoginModal
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
            onSuccess={(userEmail) => {
              showToast(`☁️ Conectado a TurnoSmart Nube como ${userEmail}.`);
            }}
          />
        </Suspense>
      )}

      {/* Sistema de Tutorial Interactivo estilo Videojuego */}
      <TutorialOverlay
        phase={tutorialPhase}
        missionIndex={missionIndex}
        xp={tutorialProgress.xp}
        isReplay={isTutorialReplay}
        activeTab={activeTab === 'fleet' || activeTab === 'reports' ? 'matrix' : activeTab}
        isAIOptimizerOpen={isAIOptimizerOpen}
        onStartMissions={handleStartMissions}
        onExitTutorial={() => {
          if (!tutorialProgress.completed) {
            const skippedState: TutorialProgress = {
              ...tutorialProgress,
              completed: true,
            };
            setTutorialProgress(skippedState);
            storageService.saveTutorialState(skippedState);
            showToast('Entrenamiento omitido. Puedes abrirlo cuando quieras desde el botón "Tutorial".');
          }
          setTutorialPhase('idle');
          setIsTutorialReplay(false);
        }}
        onFinishVictory={handleFinishTutorialVictory}
        onQuickNavigate={(tab) => setActiveTab(tab)}
      />
    </div>
  );
};

