import React, { useState } from 'react';
import {
  Bus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Settings,
  RotateCcw,
  Key,
  Calendar,
  Layers,
  FileSpreadsheet,
  Sun,
  Moon,
  Menu,
  X,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Navigation,
  Search,
  Bell,
  Send,
  Trash2,
  BarChart3,
} from 'lucide-react';
import { Employee, RosterAuditSummary, ThemeMode } from '../../types';
import { MONTH_NAMES, POSITION_CONFIG } from '../../data/constants';

export type NavTabId = 'matrix' | 'fleet' | 'portal' | 'requests' | 'audit' | 'staff' | 'reports';

interface NavbarProps {
  currentUser: Employee;
  employees: Employee[];
  onSelectUser: (user: Employee) => void;
  auditSummary: RosterAuditSummary;
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onOpenAIOptimizer: () => void;
  onOpenApiKeyModal: () => void;
  onOpenCommandPalette?: () => void;
  onOpenNotifications?: () => void;
  onOpenTelegramCopilot?: () => void;
  isTelegramLive?: boolean;
  totalNotificationsCount?: number;
  onResetData: () => void;
  onClearDemoData?: () => void;
  onExportExcel: () => void;
  pendingRequestsCount: number;
  pendingProfilesCount?: number;
  delayedUnitsCount?: number;
  urgentDocsCountForCurrentUser?: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSetTheme?: (theme: ThemeMode) => void;
  currentYear: number;
  currentMonth: number;
  onChangeMonth: (year: number, month: number) => void;
  tutorialCompleted?: boolean;
  tutorialXp?: number;
  onStartTutorial?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  employees,
  onSelectUser,
  auditSummary,
  activeTab,
  onSelectTab,
  onOpenAIOptimizer,
  onOpenApiKeyModal,
  onOpenCommandPalette,
  onOpenNotifications,
  onOpenTelegramCopilot,
  isTelegramLive = false,
  totalNotificationsCount = 0,
  onResetData,
  onClearDemoData,
  onExportExcel,
  pendingRequestsCount,
  pendingProfilesCount = 0,
  delayedUnitsCount = 0,
  urgentDocsCountForCurrentUser = 0,
  theme,
  onToggleTheme,
  onSetTheme,
  currentYear,
  currentMonth,
  onChangeMonth,
  tutorialCompleted = false,
  tutorialXp = 0,
  onStartTutorial,
}) => {
  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleTabClick = (tab: NavTabId) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const handleSelectTheme = (newTheme: ThemeMode) => {
    if (newTheme === theme) return;
    if (onSetTheme) {
      onSetTheme(newTheme);
    } else {
      onToggleTheme();
    }
  };

  return (
    <header className="bg-white/98 dark:bg-slate-900/98 md:bg-white/85 md:dark:bg-slate-900/90 md:backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 shadow-[0_1px_14px_rgba(15,23,42,0.04)] sticky top-0 z-40 transition-colors duration-300 w-full">
      {/* Barra superior principal */}
      <div className="max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Identidad de la Marca Corporativa */}
        <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0 min-w-0 group">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 p-0.5 shadow-md shadow-sky-500/20 flex-shrink-0 transition-transform duration-200 group-hover:scale-105">
            <div className="w-full h-full bg-gradient-to-br from-sky-500 to-indigo-600 dark:from-slate-950 dark:to-slate-900 rounded-[10px] flex items-center justify-center">
              <Bus className="w-4 h-4 sm:w-5 sm:h-5 text-white dark:text-sky-400" />
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-extrabold text-base sm:text-xl tracking-tight text-slate-900 dark:text-white truncate">
                Turno<span className="text-sky-600 dark:text-sky-400">Smart</span>
              </span>
              <span className="hidden xs:inline-flex text-[9px] sm:text-[10px] uppercase font-bold tracking-widest px-1.5 sm:px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-200/90 dark:border-sky-500/20 flex-shrink-0">
                Enterprise
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 hidden 2xl:block truncate">
              Gestión Integral & Validación Laboral • Tucumán
            </p>
          </div>
        </div>

        {/* Semáforo Global Clickeable (Visible en xl+ para notebooks y escritorio) */}
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => handleTabClick('audit')}
            title="Ir al panel de Auditoría Legal & Semáforo"
            className="hidden xl:flex items-center gap-2.5 bg-slate-50/90 hover:bg-white dark:bg-slate-950/70 dark:hover:bg-slate-950 border border-slate-200/90 dark:border-slate-800/80 px-3.5 py-1.5 rounded-full shadow-xs hover:shadow-sm flex-shrink-0 transition-all active:scale-98"
          >
            <div className="flex items-center gap-1.5">
              {auditSummary.totalViolations > 0 ? (
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                </span>
              ) : (
                <span className="inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              )}
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Semáforo:</span>
            </div>

            {auditSummary.totalViolations > 0 ? (
              <div className="flex items-center gap-1 text-xs text-rose-700 dark:text-rose-400 font-bold bg-rose-50 dark:bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-500/20 tabular-nums">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{auditSummary.totalViolations} Infracciones</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 font-medium bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/20">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>100% Conforme</span>
              </div>
            )}

            <div className="hidden 2xl:block h-4 w-px bg-slate-200 dark:bg-slate-800" />

            <div className="hidden 2xl:block text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              Ahorro:{' '}
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                ${auditSummary.estimatedFinesAvoidedArs.toLocaleString('es-AR')} ARS
              </span>
            </div>
          </button>
        )}

        {/* Acciones Rápidas & Switchers */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          {/* Navegador Multimes Flexible (visible en sm+) */}
          <div className="hidden sm:flex items-center bg-slate-100/85 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-0.5 sm:p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                if (currentMonth === 1) onChangeMonth(currentYear - 1, 12);
                else onChangeMonth(currentYear, currentMonth - 1);
              }}
              className="p-1 sm:p-1.5 hover:bg-white hover:shadow-xs dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white transition-all duration-150 active:scale-95"
              title="Mes anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <span className="px-1.5 sm:px-2 font-bold text-slate-800 dark:text-slate-100 text-center text-[11px] sm:text-xs whitespace-nowrap tabular-nums">
              {MONTH_NAMES[currentMonth - 1]} {currentYear}
            </span>

            <button
              type="button"
              onClick={() => {
                if (currentMonth === 12) onChangeMonth(currentYear + 1, 1);
                else onChangeMonth(currentYear, currentMonth + 1);
              }}
              className="p-1 sm:p-1.5 hover:bg-white hover:shadow-xs dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white transition-all duration-150 active:scale-95"
              title="Mes siguiente"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {isSuperAdmin && (
            <>
              {/* Botón Optimizar con IA (visible en md+) */}
              <button
                type="button"
                data-tour="ai-optimizer-trigger"
                onClick={onOpenAIOptimizer}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-sky-600/20 hover:shadow-lg hover:shadow-sky-500/25 hover:-translate-y-px transition-all duration-200 active:scale-95"
                title="Generar o balancear diagrama con Asistente IA"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-200 animate-pulse" />
                <span>Optimizar con IA</span>
              </button>

              {/* Botón Exportar Excel (visible en 2xl+, y en menú móvil / Toolbar en pantallas menores) */}
              <button
                type="button"
                onClick={onExportExcel}
                className="hidden 2xl:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200/90 dark:border-slate-700 shadow-xs hover:shadow-sm hover:-translate-y-px transition-all duration-200 active:scale-95"
                title="Descargar diagrama en Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Exportar Excel</span>
              </button>
            </>
          )}

          {/* Selector de Identidad Demo (visible en md+ para Tablets y Desktop) */}
          <div className="hidden md:flex items-center gap-1.5 bg-slate-100/85 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-1">
            <span className="hidden xl:inline text-[11px] text-slate-500 dark:text-slate-400 pl-2">Perfil:</span>
            <select
              value={currentUser.id}
              onChange={(e) => {
                const found = employees.find((u) => u.id === e.target.value);
                if (found) onSelectUser(found);
              }}
              aria-label="Seleccionar perfil demo"
              className="max-w-[148px] lg:max-w-[190px] xl:max-w-none bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 border border-slate-200/60 dark:border-0 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-sky-500/20 focus:outline-none font-medium cursor-pointer shadow-xs transition-colors truncate"
            >
              <optgroup label="Gerencia (Super Admin)">
                {employees
                  .filter((e) => e.role === 'SUPER_ADMIN')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      👔 {e.nombre} {e.apellido} (Gerente)
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Choferes">
                {employees
                  .filter((e) => e.role === 'OPERATIVO' && e.puesto === 'CHOFER')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      🚍 {e.nombre} {e.apellido} ({e.legajo}){e.estadoPerfil !== 'APROBADO' ? ` [${e.estadoPerfil}]` : ''}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Mecánicos">
                {employees
                  .filter((e) => e.role === 'OPERATIVO' && e.puesto === 'MECANICO')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      🔧 {e.nombre} {e.apellido} ({e.legajo}){e.estadoPerfil !== 'APROBADO' ? ` [${e.estadoPerfil}]` : ''}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Inspectores">
                {employees
                  .filter((e) => e.role === 'OPERATIVO' && e.puesto === 'INSPECTOR')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      🛡️ {e.nombre} {e.apellido} ({e.legajo}){e.estadoPerfil !== 'APROBADO' ? ` [${e.estadoPerfil}]` : ''}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          {/* CONTROL SEGMENTADO MODO DÍA / MODO NOCHE (Visible SIEMPRE en móvil y desktop) */}
          <div
            data-tour="theme-switcher"
            className="flex items-center bg-slate-100/95 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700 p-0.5 sm:p-1 rounded-xl shadow-xs flex-shrink-0"
            role="group"
            aria-label="Selector de tema Día y Noche"
          >
            {/* Opción MODO DÍA */}
            <button
              type="button"
              onClick={() => handleSelectTheme('light')}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold transition-all duration-200 active:scale-95 ${
                theme === 'light'
                  ? 'bg-white text-amber-700 shadow-sm border border-amber-200/90 ring-1 ring-amber-400/30'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              title="Activar Modo Día (Fondo Claro y Luminoso)"
              aria-pressed={theme === 'light'}
            >
              <Sun className={`w-3.5 h-3.5 transition-transform duration-300 ${theme === 'light' ? 'text-amber-500 fill-amber-400 rotate-12' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">Día</span>
            </button>

            {/* Opción MODO NOCHE */}
            <button
              type="button"
              onClick={() => handleSelectTheme('dark')}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold transition-all duration-200 active:scale-95 ${
                theme === 'dark'
                  ? 'bg-slate-950 text-sky-400 shadow-sm border border-sky-500/50 ring-1 ring-sky-500/40'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              title="Activar Modo Noche (Fondo Oscuro para Taller y Noche)"
              aria-pressed={theme === 'dark'}
            >
              <Moon className={`w-3.5 h-3.5 transition-transform duration-300 ${theme === 'dark' ? 'text-sky-400 fill-sky-400 -rotate-12' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">Noche</span>
            </button>
          </div>

          {/* Botón Modo Aprendizaje / Tutorial Interactivo */}
          {onStartTutorial && (
            <button
              type="button"
              data-tour="tutorial-trigger"
              onClick={onStartTutorial}
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border shadow-xs transition-all duration-150 active:scale-95 flex-shrink-0 ${
                tutorialCompleted
                  ? 'bg-white hover:bg-indigo-50/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-indigo-700 dark:text-indigo-300 border-indigo-200/90 dark:border-indigo-700/60'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500 shadow-indigo-600/20'
              }`}
              title={tutorialCompleted ? `Entrenamiento completado (${tutorialXp} XP). Clic para repetir` : 'Abrir Tutorial Guiado'}
            >
              <GraduationCap className="w-4 h-4" />
              <span className="hidden xl:inline">{tutorialCompleted ? 'Tutorial' : 'Entrenar'}</span>
            </button>
          )}

          {/* Botón Buscador Global / Command Palette (Visible SIEMPRE en móvil, tablet y desktop) */}
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="flex items-center gap-2 p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-100/90 hover:bg-white dark:bg-slate-800/90 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700 text-xs font-semibold shadow-xs transition-all active:scale-95 flex-shrink-0"
              title="Búsqueda Global de Personal, Unidades y Acciones (Ctrl+K)"
            >
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-sky-600 dark:text-sky-400" />
              <span className="hidden xl:inline text-slate-500 dark:text-slate-400">Buscar...</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white dark:bg-slate-900 text-slate-500 rounded border border-slate-200 dark:border-slate-700">
                Ctrl+K
              </kbd>
            </button>
          )}

          {/* Botón Copiloto IA & Telegram Bot */}
          {onOpenTelegramCopilot && (
            <button
              type="button"
              data-tour="telegram-copilot-trigger"
              onClick={onOpenTelegramCopilot}
              className="relative flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-[#0088cc] hover:bg-sky-600 text-white text-xs font-bold shadow-sm shadow-sky-600/20 transition-all duration-150 active:scale-95 flex-shrink-0"
              title="Abrir Copiloto IA Operativo y Bot de Telegram en Vivo"
            >
              <Send className="w-3.5 h-3.5 -rotate-12" />
              <span className="hidden lg:inline">Chat IA / Telegram</span>
              {isTelegramLive && (
                <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              )}
            </button>
          )}

          {/* Botón Campana Centro de Notificaciones & Bitácora */}
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative p-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700 shadow-xs transition-all duration-150 active:scale-95 flex-shrink-0"
              title={`Centro de Alertas & Bitácora (${totalNotificationsCount} activas)`}
            >
              <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {totalNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums shadow-xs">
                  {totalNotificationsCount}
                </span>
              )}
            </button>
          )}

          {/* Ajustes API Key (Desktop lg+) */}
          <button
            type="button"
            onClick={onOpenApiKeyModal}
            className="hidden lg:flex p-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700 shadow-xs transition-all duration-150 active:scale-95 flex-shrink-0"
            title="Configuración de Claves API (Google Maps & Gemini)"
          >
            <Key className="w-4 h-4 text-amber-500" />
          </button>

          {/* Borrar Datos Demo / Iniciar con Datos Reales (Desktop lg+) */}
          {isSuperAdmin && onClearDemoData && (
            <button
              type="button"
              onClick={onClearDemoData}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200/90 dark:border-rose-800/80 text-xs font-bold shadow-xs transition-all duration-150 active:scale-95 flex-shrink-0"
              title="Borrar todos los datos de prueba para comenzar desde cero con datos reales"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">Iniciar Real</span>
            </button>
          )}

          {/* Reset Demo Data (Desktop lg+) */}
          <button
            type="button"
            onClick={onResetData}
            className="hidden lg:flex p-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700 shadow-xs transition-all duration-150 active:scale-95 flex-shrink-0"
            title="Restaurar datos iniciales de demostración"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Botón Menú Móvil y Tablet (Hamburger para < lg) */}
          <button
            type="button"
            data-tour="mobile-menu-btn"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden flex-shrink-0 p-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700 shadow-xs transition-all active:scale-95"
            aria-label="Abrir menú de opciones"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Barra de pestañas de navegación (Tablet md+ / Laptop / Desktop) */}
      <div className="hidden md:flex max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 border-t border-slate-200/70 dark:border-slate-800/80 items-center gap-1.5 overflow-x-auto no-scrollbar py-1.5 bg-slate-50/40 dark:bg-transparent">
        {isSuperAdmin ? (
          <>
            <button
              type="button"
              data-tour="tab-matrix"
              onClick={() => onSelectTab('matrix')}
              className={`flex items-center gap-1.5 lg:gap-2 px-3 lg:px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'matrix'
                  ? 'bg-white dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200/90 dark:border-sky-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Matriz Mensual de Turnos</span>
              <span className="lg:hidden">Matriz de Turnos</span>
            </button>

            <button
              type="button"
              data-tour="tab-fleet"
              onClick={() => onSelectTab('fleet')}
              className={`flex items-center gap-1.5 lg:gap-2 px-3 lg:px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'fleet'
                  ? 'bg-white dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/90 dark:border-emerald-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Navigation className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Tránsito Google Maps, Relevos & Taller</span>
              <span className="lg:hidden">Tránsito & Taller</span>
              {delayedUnitsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                  {delayedUnitsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="tab-audit"
              onClick={() => onSelectTab('audit')}
              className={`flex items-center gap-1.5 lg:gap-2 px-3 lg:px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'audit'
                  ? 'bg-white dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200/90 dark:border-rose-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Auditoría Legal & Semáforo</span>
              <span className="lg:hidden">Auditoría Legal</span>
              {auditSummary.totalViolations > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                  {auditSummary.totalViolations}
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="tab-requests"
              onClick={() => onSelectTab('requests')}
              className={`flex items-center gap-1.5 lg:gap-2 px-3 lg:px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'requests'
                  ? 'bg-white dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200/90 dark:border-amber-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Buzón de Solicitudes</span>
              <span className="lg:hidden">Solicitudes</span>
              {pendingRequestsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] tabular-nums">
                  {pendingRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="tab-staff"
              onClick={() => onSelectTab('staff')}
              className={`flex items-center gap-1.5 lg:gap-2 px-3 lg:px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'staff'
                  ? 'bg-white dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200/90 dark:border-indigo-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Gestión de Personal ({employees.length})</span>
              <span className="lg:hidden">Personal ({employees.length})</span>
              {pendingProfilesCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] animate-pulse tabular-nums">
                  {pendingProfilesCount} pend.
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="tab-reports"
              onClick={() => onSelectTab('reports')}
              className={`flex items-center gap-1.5 lg:gap-2 px-3 lg:px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'reports'
                  ? 'bg-white dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200/90 dark:border-rose-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Informes & PDF</span>
              <span className="lg:hidden">Informes</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onSelectTab('portal')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'portal'
                  ? 'bg-white dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200/90 dark:border-sky-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Mi Dashboard & Licencias</span>
              {urgentDocsCountForCurrentUser > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold animate-pulse tabular-nums">
                  {urgentDocsCountForCurrentUser} doc. por renovar
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('fleet')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-98 ${
                activeTab === 'fleet'
                  ? 'bg-white dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/90 dark:border-emerald-500/30 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Navigation className="w-4 h-4" />
              <span>Tránsito en Vivo & Taller</span>
            </button>

            <div className="ml-auto text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <span>Puesto:</span>
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${POSITION_CONFIG[currentUser.puesto].badgeClass}`}>
                {POSITION_CONFIG[currentUser.puesto].label}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Menú Desplegable Móvil y Tablet (Drawer para < lg) */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 space-y-3 animate-drawer-down shadow-lg max-h-[calc(100dvh-4.5rem)] overflow-y-auto">
          {/* Selector de perfil móvil/tablet */}
          <div>
            <label className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block mb-1">
              Simular Perfil Demo:
            </label>
            <select
              value={currentUser.id}
              onChange={(e) => {
                const found = employees.find((u) => u.id === e.target.value);
                if (found) {
                  onSelectUser(found);
                  setMobileMenuOpen(false);
                }
              }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 font-medium shadow-xs"
            >
              <optgroup label="Gerencia">
                {employees
                  .filter((e) => e.role === 'SUPER_ADMIN')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      👔 {e.nombre} {e.apellido} (Gerente)
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Choferes">
                {employees
                  .filter((e) => e.role === 'OPERATIVO' && e.puesto === 'CHOFER')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      🚍 {e.nombre} {e.apellido} ({e.legajo}){e.estadoPerfil !== 'APROBADO' ? ` [${e.estadoPerfil}]` : ''}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Mecánicos">
                {employees
                  .filter((e) => e.role === 'OPERATIVO' && e.puesto === 'MECANICO')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      🔧 {e.nombre} {e.apellido} ({e.legajo}){e.estadoPerfil !== 'APROBADO' ? ` [${e.estadoPerfil}]` : ''}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Inspectores">
                {employees
                  .filter((e) => e.role === 'OPERATIVO' && e.puesto === 'INSPECTOR')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      🛡️ {e.nombre} {e.apellido} ({e.legajo}){e.estadoPerfil !== 'APROBADO' ? ` [${e.estadoPerfil}]` : ''}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          {/* Navegador Multimes Móvil */}
          <div className="flex items-center justify-between p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
            <span className="text-slate-500 dark:text-slate-400 pl-1">Período:</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (currentMonth === 1) onChangeMonth(currentYear - 1, 12);
                  else onChangeMonth(currentYear, currentMonth - 1);
                }}
                className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-bold text-slate-900 dark:text-white px-2">
                {MONTH_NAMES[currentMonth - 1]} {currentYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (currentMonth === 12) onChangeMonth(currentYear + 1, 1);
                  else onChangeMonth(currentYear, currentMonth + 1);
                }}
                className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Selector de Modo Día / Noche Explícito y Táctil para Móvil */}
          <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 space-y-2 shadow-xs">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>Modo de Pantalla:</span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                theme === 'light' ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-sky-950 text-sky-400 border border-sky-800'
              }`}>
                {theme === 'light' ? '☀️ Modo Día' : '🌙 Modo Noche'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectTheme('light')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 border ${
                  theme === 'light'
                    ? 'bg-white text-amber-800 border-amber-200 shadow-sm ring-2 ring-amber-400/25'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-transparent hover:bg-white'
                }`}
              >
                <Sun className={`w-4 h-4 ${theme === 'light' ? 'text-amber-500 fill-amber-400' : 'text-slate-400'}`} />
                <span>Modo Día</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTheme('dark')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 border ${
                  theme === 'dark'
                    ? 'bg-slate-950 text-sky-400 border-sky-500 shadow-sm ring-2 ring-sky-500/30'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-transparent hover:bg-white'
                }`}
              >
                <Moon className={`w-4 h-4 ${theme === 'dark' ? 'text-sky-400 fill-sky-400' : 'text-slate-400'}`} />
                <span>Modo Noche</span>
              </button>
            </div>
          </div>

          {/* Botón IA Móvil para SuperAdmin */}
          {isSuperAdmin && (
            <button
              type="button"
              data-tour="ai-optimizer-trigger"
              onClick={() => {
                onOpenAIOptimizer();
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-sky-600/20 transition-all active:scale-98"
            >
              <Sparkles className="w-4 h-4 text-sky-200 animate-pulse" />
              <span>Optimizar Diagrama con IA</span>
            </button>
          )}

          {/* Pestañas de navegación */}
          <div className="space-y-1 pt-1">
            {isSuperAdmin ? (
              <>
                <button
                  type="button"
                  data-tour="tab-matrix"
                  onClick={() => handleTabClick('matrix')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-98 ${
                    activeTab === 'matrix'
                      ? 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4" />
                    <span>Matriz de Turnos (Grilla/Agenda)</span>
                  </div>
                </button>

                <button
                  type="button"
                  data-tour="tab-fleet"
                  onClick={() => handleTabClick('fleet')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-98 ${
                    activeTab === 'fleet'
                      ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Navigation className="w-4 h-4" />
                    <span>Tránsito Google Maps, Relevos & Taller</span>
                  </div>
                  {delayedUnitsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                      {delayedUnitsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-tour="tab-audit"
                  onClick={() => handleTabClick('audit')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-98 ${
                    activeTab === 'audit'
                      ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Auditoría Legal & Semáforo</span>
                  </div>
                  {auditSummary.totalViolations > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                      {auditSummary.totalViolations}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-tour="tab-requests"
                  onClick={() => handleTabClick('requests')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-98 ${
                    activeTab === 'requests'
                      ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    <span>Buzón de Solicitudes</span>
                  </div>
                  {pendingRequestsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
                      {pendingRequestsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-tour="tab-staff"
                  onClick={() => handleTabClick('staff')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-98 ${
                    activeTab === 'staff'
                      ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    <span>Gestión de Personal ({employees.length})</span>
                  </div>
                  {pendingProfilesCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
                      {pendingProfilesCount} pend.
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-tour="tab-reports"
                  onClick={() => handleTabClick('reports')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-98 ${
                    activeTab === 'reports'
                      ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4" />
                    <span>Gráficas & Informes PDF</span>
                  </div>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleTabClick('portal')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold ${
                    activeTab === 'portal'
                      ? 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    <span>Mi Dashboard & Licencias</span>
                  </div>
                  {urgentDocsCountForCurrentUser > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                      {urgentDocsCountForCurrentUser} doc.
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleTabClick('fleet')}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold ${
                    activeTab === 'fleet'
                      ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-transparent'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Navigation className="w-4 h-4" />
                    <span>Tránsito en Vivo & Taller</span>
                  </div>
                </button>
              </>
            )}
          </div>

          {/* Acciones del menú móvil */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            {isSuperAdmin && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onExportExcel();
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Exportar Excel</span>
                </button>

                {onClearDemoData && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearDemoData();
                      setMobileMenuOpen(false);
                    }}
                    className="flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Borrar Demo (Iniciar Real)</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 ml-auto">
              {onStartTutorial && (
                <button
                  type="button"
                  onClick={() => {
                    onStartTutorial();
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold"
                  title="Tutorial interactivo"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Tutorial</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onOpenApiKeyModal();
                  setMobileMenuOpen(false);
                }}
                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                title="API Key"
              >
                <Key className="w-4 h-4 text-amber-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetData();
                  setMobileMenuOpen(false);
                }}
                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                title="Restaurar Demo"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barra de Navegación Inferior Táctil Fija para Móviles (Mobile Bottom Navigation Bar) */}
      <nav
        aria-label="Navegación rápida móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/98 dark:bg-slate-900/98 border-t border-slate-200/90 dark:border-slate-800 px-1.5 pt-1.5 pb-safe-bottom flex items-center justify-around shadow-[0_-4px_16px_rgba(15,23,42,0.06)] no-print"
      >
        {isSuperAdmin ? (
          <>
            <button
              type="button"
              onClick={() => handleTabClick('matrix')}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'matrix'
                  ? 'text-sky-600 dark:text-sky-400 bg-sky-50/90 dark:bg-sky-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Turnos</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabClick('fleet')}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'fleet'
                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50/90 dark:bg-emerald-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Navigation className="w-4 h-4" />
              <span>Tránsito</span>
              {delayedUnitsCount > 0 && (
                <span className="absolute top-0.5 right-3 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                  {delayedUnitsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick('audit')}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'audit'
                  ? 'text-rose-600 dark:text-rose-400 bg-rose-50/90 dark:bg-rose-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Auditoría</span>
              {auditSummary.totalViolations > 0 && (
                <span className="absolute top-0.5 right-3 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                  {auditSummary.totalViolations}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick('requests')}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'requests'
                  ? 'text-amber-700 dark:text-amber-400 bg-amber-50/90 dark:bg-amber-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Solicitudes</span>
              {pendingRequestsCount > 0 && (
                <span className="absolute top-0.5 right-2.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center tabular-nums">
                  {pendingRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick('staff')}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'staff'
                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/90 dark:bg-indigo-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Personal</span>
              {pendingProfilesCount > 0 && (
                <span className="absolute top-0.5 right-3 min-w-[14px] h-[14px] px-0.5 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center tabular-nums">
                  {pendingProfilesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick('reports')}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'reports'
                  ? 'text-rose-600 dark:text-rose-400 bg-rose-50/90 dark:bg-rose-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Informes</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => handleTabClick('portal')}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'portal'
                  ? 'text-sky-600 dark:text-sky-400 bg-sky-50/90 dark:bg-sky-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Mi Portal</span>
              {urgentDocsCountForCurrentUser > 0 && (
                <span className="absolute top-0.5 right-4 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                  {urgentDocsCountForCurrentUser}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick('fleet')}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold transition-all active:scale-95 ${
                activeTab === 'fleet'
                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50/90 dark:bg-emerald-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Navigation className="w-4 h-4" />
              <span>Tránsito & Taller</span>
            </button>

            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold text-slate-500 dark:text-slate-400 active:scale-95"
              >
                <Search className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Buscar</span>
              </button>
            )}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-1 rounded-xl text-[10px] font-bold text-slate-500 dark:text-slate-400 active:scale-95"
              >
                <Bell className="w-4 h-4" />
                <span>Alertas</span>
                {totalNotificationsCount > 0 && (
                  <span className="absolute top-0.5 right-4 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                    {totalNotificationsCount}
                  </span>
                )}
              </button>
            )}
          </>
        )}
      </nav>
    </header>
  );
};

