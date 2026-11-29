import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  X,
  User,
  Bus,
  Wrench,
  Sparkles,
  FileSpreadsheet,
  Sun,
  Moon,
  Undo2,
  GraduationCap,
  ShieldAlert,
  Navigation,
  ChevronRight,
  FileWarning,
  Upload,
} from 'lucide-react';
import { Employee, FleetUnit, MechanicalIncident, ThemeMode } from '../../types';
import { POSITION_CONFIG } from '../../data/constants';
import { getEmployeeDocumentSummary } from '../../services/legalEngine';
import { NavTabId } from '../layout/Navbar';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: Employee[];
  fleetUnits: FleetUnit[];
  incidents: MechanicalIncident[];
  theme: ThemeMode;
  canUndo: boolean;
  onSelectEmployee360: (emp: Employee) => void;
  onSwitchUserProfile: (emp: Employee) => void;
  onNavigateTab: (tab: NavTabId) => void;
  onOpenAIOptimizer: () => void;
  onOpenBulkImport?: () => void;
  onExportExcel: () => void;
  onToggleTheme: () => void;
  onUndo: () => void;
  onStartTutorial: () => void;
}

interface CommandItem {
  id: string;
  category: 'ACCIONES' | 'PERSONAL' | 'FLOTA_TALLER';
  title: string;
  subtitle: string;
  badge?: string;
  badgeColor?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  employees,
  fleetUnits,
  incidents,
  theme,
  canUndo,
  onSelectEmployee360,
  onSwitchUserProfile,
  onNavigateTab,
  onOpenAIOptimizer,
  onOpenBulkImport,
  onExportExcel,
  onToggleTheme,
  onUndo,
  onStartTutorial,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
    }
  }, [isOpen]);

  const allItems = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];

    // 1. Acciones rápidas
    if (onOpenBulkImport) {
      list.push({
        id: 'act-import',
        category: 'ACCIONES',
        title: 'Importar Personal y Turnos Masivamente desde Excel (.xlsx) o CSV (.csv)',
        subtitle: 'Carga nómina completa o planilla mensual arrastrando tu archivo',
        badge: 'Excel / CSV',
        badgeColor: 'bg-emerald-600 text-white',
        icon: <Upload className="w-4 h-4 text-emerald-500" />,
        action: () => {
          onClose();
          onOpenBulkImport();
        },
      });
    }

    list.push({
      id: 'act-ai',
      category: 'ACCIONES',
      title: 'Optimizar Diagrama Mensual con IA (Motor 5x2 / Gemini)',
      subtitle: 'Balancea francos dobles y elimina infracciones legales en 1 clic',
      badge: 'IA',
      badgeColor: 'bg-sky-600 text-white',
      icon: <Sparkles className="w-4 h-4 text-sky-500" />,
      action: () => {
        onClose();
        onOpenAIOptimizer();
      },
    });

    list.push({
      id: 'act-fleet',
      category: 'ACCIONES',
      title: 'Abrir Centro de Tránsito Google Maps, Relevos & Taller',
      subtitle: 'Ver demoras por coche, impacto en relevos y órdenes mecánicas',
      badge: 'Ruta en Vivo',
      badgeColor: 'bg-emerald-600 text-white',
      icon: <Navigation className="w-4 h-4 text-emerald-500" />,
      action: () => {
        onClose();
        onNavigateTab('fleet');
      },
    });

    if (canUndo) {
      list.push({
        id: 'act-undo',
        category: 'ACCIONES',
        title: 'Deshacer último cambio en la Matriz de Turnos (Ctrl+Z)',
        subtitle: 'Restaurar el estado inmediatamente anterior del diagrama',
        badge: 'Ctrl+Z',
        badgeColor: 'bg-slate-700 text-white',
        icon: <Undo2 className="w-4 h-4 text-amber-500" />,
        action: () => {
          onUndo();
          onClose();
        },
      });
    }

    list.push({
      id: 'act-excel',
      category: 'ACCIONES',
      title: 'Exportar Diagrama Mensual a Excel (.xlsx)',
      subtitle: 'Descargar planilla oficial con turnos, horas y cumplimiento',
      icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600" />,
      action: () => {
        onClose();
        onExportExcel();
      },
    });

    list.push({
      id: 'act-theme',
      category: 'ACCIONES',
      title: theme === 'light' ? 'Cambiar a Modo Noche (Oscuro)' : 'Cambiar a Modo Día (Claro)',
      subtitle: 'Alternar estética visual del sistema',
      icon:
        theme === 'light' ? (
          <Moon className="w-4 h-4 text-sky-500" />
        ) : (
          <Sun className="w-4 h-4 text-amber-500" />
        ),
      action: () => {
        onToggleTheme();
        onClose();
      },
    });

    list.push({
      id: 'act-audit',
      category: 'ACCIONES',
      title: 'Ir a Auditoría Legal & Semáforo LCT',
      subtitle: 'Inspeccionar cumplimiento de Ley 11.544 y Art. 197 LCT',
      icon: <ShieldAlert className="w-4 h-4 text-rose-500" />,
      action: () => {
        onClose();
        onNavigateTab('audit');
      },
    });

    list.push({
      id: 'act-tutorial',
      category: 'ACCIONES',
      title: 'Iniciar Tutorial Guiado Interactivo',
      subtitle: 'Recorrido paso a paso estilo videojuego con misiones XP',
      icon: <GraduationCap className="w-4 h-4 text-indigo-500" />,
      action: () => {
        onClose();
        onStartTutorial();
      },
    });

    // 2. Personal (Ficha 360° o simular dashboard)
    employees
      .filter((e) => e.role === 'OPERATIVO')
      .forEach((emp) => {
        const pos = POSITION_CONFIG[emp.puesto];
        const docSum = getEmployeeDocumentSummary(emp);
        const docTag =
          docSum.worstState === 'VENCIDO'
            ? 'DOC VENCIDA'
            : docSum.worstState === 'POR_VENCER'
            ? 'DOC ≤15D'
            : pos.label;
        const docColor =
          docSum.worstState === 'VENCIDO'
            ? 'bg-rose-600 text-white'
            : docSum.worstState === 'POR_VENCER'
            ? 'bg-amber-500 text-slate-950'
            : pos.badgeClass;

        list.push({
          id: `emp-360-${emp.id}`,
          category: 'PERSONAL',
          title: `${emp.nombre} ${emp.apellido} (${emp.legajo}) — Ver Ficha 360°`,
          subtitle: `${pos.label} • Preferencia: ${emp.preferenciaTurno} • Clic para abrir inspector lateral`,
          badge: docTag,
          badgeColor: docColor,
          icon:
            docSum.worstState !== 'VIGENTE' ? (
              <FileWarning className="w-4 h-4 text-rose-500" />
            ) : (
              <User className="w-4 h-4 text-sky-500" />
            ),
          action: () => {
            onClose();
            onSelectEmployee360(emp);
          },
        });

        list.push({
          id: `emp-sim-${emp.id}`,
          category: 'PERSONAL',
          title: `Abrir Dashboard Personal de ${emp.nombre} ${emp.apellido}`,
          subtitle: `Simular sesión como ${pos.label} (${emp.legajo}) para ver sus alertas y credencial QR`,
          badge: 'Simular Perfil',
          badgeColor: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
          icon: <User className="w-4 h-4 text-indigo-500" />,
          action: () => {
            onClose();
            onSwitchUserProfile(emp);
          },
        });
      });

    // 3. Unidades de Flota y Órdenes de Taller
    fleetUnits.forEach((u) => {
      list.push({
        id: `unit-${u.id}`,
        category: 'FLOTA_TALLER',
        title: `${u.interno} (${u.patente}) — ${u.linea}`,
        subtitle: `📍 ${u.tramoActual} • Demora: +${u.demoraMinutos} min • Relevo: ${u.cabeceraRelevo}`,
        badge:
          u.estadoUnidad === 'EN_TALLER'
            ? 'EN TALLER'
            : u.estadoUnidad === 'RESERVA'
            ? 'RESERVA'
            : u.demoraMinutos >= 10
            ? `+${u.demoraMinutos}m DEMORA`
            : 'EN SERVICIO',
        badgeColor:
          u.estadoUnidad === 'EN_TALLER'
            ? 'bg-amber-500 text-slate-950'
            : u.demoraMinutos >= 10
            ? 'bg-rose-600 text-white'
            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300',
        icon: <Bus className="w-4 h-4 text-sky-500" />,
        action: () => {
          onClose();
          onNavigateTab('fleet');
        },
      });
    });

    incidents
      .filter((i) => i.estado !== 'RESUELTA')
      .forEach((inc) => {
        list.push({
          id: `inc-${inc.id}`,
          category: 'FLOTA_TALLER',
          title: `Orden Taller ${inc.interno}: ${inc.descripcion.slice(0, 48)}...`,
          subtitle: `Reportó: ${inc.reportadoPorNombre} • Mecánico: ${inc.mecanicoAsignadoNombre || 'Guardia'}`,
          badge: inc.estado,
          badgeColor: 'bg-amber-500 text-slate-950',
          icon: <Wrench className="w-4 h-4 text-amber-500" />,
          action: () => {
            onClose();
            onNavigateTab('fleet');
          },
        });
      });

    return list;
  }, [
    employees,
    fleetUnits,
    incidents,
    theme,
    canUndo,
    onClose,
    onOpenAIOptimizer,
    onNavigateTab,
    onUndo,
    onExportExcel,
    onToggleTheme,
    onStartTutorial,
    onSelectEmployee360,
    onSwitchUserProfile,
  ]);

  const filteredItems = useMemo(() => {
    if (!query.trim()) return allItems.slice(0, 14);
    const term = query.toLowerCase();
    return allItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(term) ||
          item.subtitle.toLowerCase().includes(term) ||
          (item.badge && item.badge.toLowerCase().includes(term))
      )
      .slice(0, 18);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length > 0 ? (prev - 1 + filteredItems.length) % filteredItems.length : 0
      );
    } else if (e.key === 'Enter' && filteredItems[selectedIndex]) {
      e.preventDefault();
      filteredItems[selectedIndex].action();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="ts-modal-backdrop fixed inset-0 z-[75] flex items-start justify-center pt-14 sm:pt-20 p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden animate-modal-panel text-xs"
      >
        {/* Barra de Búsqueda */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800">
          <Search className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar chofer, legajo, interno (#102), licencia vencida o acción (Ctrl+K)..."
            className="w-full bg-transparent text-slate-900 dark:text-white placeholder-slate-400 text-xs sm:text-sm font-medium focus:outline-none"
          />
          <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono text-[10px]">
            ESC
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Lista de Resultados */}
        <div className="max-h-[62dvh] overflow-y-auto p-2 space-y-1">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              No se encontraron resultados para "{query}". Prueba con un apellido, interno (#101) o "vencida".
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.action}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl text-left transition-all ${
                    isSelected
                      ? 'bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/70'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.badge && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          item.badgeColor || 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Pie con Atajos */}
        <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-950/80 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Usa <strong>↑↓</strong> para navegar y <strong>Enter</strong> para ejecutar
          </span>
          <span className="font-semibold text-sky-600 dark:text-sky-400">
            TurnoSmart Command Center
          </span>
        </div>
      </div>
    </div>
  );
};
