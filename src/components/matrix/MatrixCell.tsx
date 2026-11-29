import React, { useState, useRef, useEffect } from 'react';
import { EmergencyReplacementCandidate, ShiftCode, LegalAlert } from '../../types';
import { SHIFTS } from '../../data/constants';
import { X, Siren, ShieldCheck, CheckCircle2 } from 'lucide-react';

interface MatrixCellProps {
  employeeId: string;
  day: number;
  shift: ShiftCode;
  onUpdateShift: (employeeId: string, day: number, newShift: ShiftCode) => void;
  paintBrushShift?: ShiftCode | null;
  onPaintStart?: (employeeId: string, day: number) => void;
  onPaintEnter?: (employeeId: string, day: number) => void;
  onFindEmergencyReplacements?: (
    absentEmployeeId: string,
    day: number,
    targetShift: ShiftCode
  ) => EmergencyReplacementCandidate[];
  onApplyEmergencyReplacement?: (
    absentEmployeeId: string,
    replacementEmployeeId: string,
    day: number,
    targetShift: ShiftCode
  ) => void;
  dayAlert?: LegalAlert;
  isWeekend?: boolean;
  dataTour?: string;
}

const MatrixCellBase: React.FC<MatrixCellProps> = ({
  employeeId,
  day,
  shift,
  onUpdateShift,
  paintBrushShift = null,
  onPaintStart,
  onPaintEnter,
  onFindEmergencyReplacements,
  onApplyEmergencyReplacement,
  dayAlert,
  isWeekend,
  dataTour,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showSosPanel, setShowSosPanel] = useState(false);
  const [sosCandidates, setSosCandidates] = useState<EmergencyReplacementCandidate[]>([]);
  const [desktopPos, setDesktopPos] = useState<{ top: number; left: number; openUp: boolean } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const shiftDef = SHIFTS[shift] || SHIFTS.F;
  const isWorkShift = !shiftDef.isRest;

  const updatePopoverPosition = (sosActive: boolean = showSosPanel) => {
    if (typeof window === 'undefined' || !buttonRef.current || window.innerWidth < 768) {
      setDesktopPos(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const popoverWidth = sosActive ? 276 : 228;
    const estimatedHeight = sosActive ? 360 : dayAlert ? 335 : 275;
    const openUp = rect.bottom + estimatedHeight > window.innerHeight - 12 && rect.top > estimatedHeight;
    const top = openUp
      ? Math.max(12, rect.top - estimatedHeight - 6)
      : Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 6);
    const centeredLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const left = Math.max(12, Math.min(window.innerWidth - popoverWidth - 12, centeredLeft));
    setDesktopPos({ top, left, openUp });
  };

  // Cerrar menú al hacer clic fuera o al hacer scroll en la grilla
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setShowSosPanel(false);
      }
    }
    function handleReposition() {
      updatePopoverPosition();
    }
    if (isOpen) {
      updatePopoverPosition();
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('resize', handleReposition);
      window.addEventListener('scroll', handleReposition, true);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, dayAlert, showSosPanel]);

  // Si se activa el pincel, cerrar cualquier popover abierto
  useEffect(() => {
    if (paintBrushShift && isOpen) {
      setIsOpen(false);
      setShowSosPanel(false);
    }
  }, [paintBrushShift, isOpen]);

  const handleOpenSos = () => {
    if (!onFindEmergencyReplacements) return;
    const found = onFindEmergencyReplacements(employeeId, day, shift);
    setSosCandidates(found);
    setShowSosPanel(true);
    updatePopoverPosition(true);
  };

  // Soporte para atajos de teclado cuando el elemento tiene foco
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const key = e.key.toUpperCase();
    if (key === 'M' || key === 'T' || key === 'N' || key === 'F' || key === 'V' || key === 'L') {
      e.preventDefault();
      onUpdateShift(employeeId, day, key as ShiftCode);
      setIsOpen(false);
      setShowSosPanel(false);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setShowSosPanel(false);
    }
  };

  return (
    <div
      ref={containerRef}
      onMouseDown={(e) => {
        if (paintBrushShift && e.button === 0 && onPaintStart) {
          e.preventDefault();
          onPaintStart(employeeId, day);
        }
      }}
      onMouseEnter={() => {
        if (paintBrushShift && onPaintEnter) {
          onPaintEnter(employeeId, day);
        }
      }}
      className={`relative min-w-[32px] sm:min-w-[34px] w-full h-9 flex items-center justify-center border-r border-b border-slate-200/80 dark:border-slate-800 select-none ${
        isWeekend ? 'bg-amber-50/35 dark:bg-slate-900/40' : ''
      } ${paintBrushShift ? 'cursor-crosshair' : ''}`}
    >
      <button
        ref={buttonRef}
        type="button"
        data-tour={dataTour}
        onClick={() => {
          if (paintBrushShift) {
            onUpdateShift(employeeId, day, paintBrushShift);
            return;
          }
          const next = !isOpen;
          setIsOpen(next);
          if (!next) setShowSosPanel(false);
        }}
        onKeyDown={handleKeyDown}
        title={
          paintBrushShift
            ? `Modo Pincel (${paintBrushShift}): Clic o arrastrar para pintar ${SHIFTS[paintBrushShift].label}`
            : `${shiftDef.label} (${shiftDef.timeRange})${dayAlert ? ` - [ALERTA] ${dayAlert.title}: ${dayAlert.message}` : ''}`
        }
        className={`w-7 h-7 rounded-lg text-xs font-bold transition-all duration-150 hover:-translate-y-px hover:shadow-xs active:scale-90 flex items-center justify-center relative border shadow-xs ${shiftDef.bgClass} ${
          paintBrushShift ? 'cursor-crosshair hover:ring-2 hover:ring-sky-400' : ''
        }`}
      >
        <span>{shift}</span>

        {/* Punto de Alerta Legal en la celda */}
        {dayAlert && (
          <span
            className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border border-white dark:border-slate-900 ${
              dayAlert.severity === 'DANGER' ? 'bg-rose-500 animate-pulse' : 'bg-amber-400'
            }`}
          />
        )}
      </button>

      {/* Popover flotante (fixed posicionado dinámicamente en desktop, bottom-sheet en móvil) */}
      {isOpen && (
        <>
          {/* Backdrop para móviles */}
          <div
            className="fixed inset-0 z-[64] bg-slate-900/35 dark:bg-slate-950/60 backdrop-blur-xs md:hidden animate-backdrop"
            onClick={() => {
              setIsOpen(false);
              setShowSosPanel(false);
            }}
          />

          <div
            data-matrix-popover="true"
            style={
              desktopPos
                ? {
                    top: `${desktopPos.top}px`,
                    left: `${desktopPos.left}px`,
                    width: showSosPanel ? '276px' : '228px',
                  }
                : undefined
            }
            className="fixed bottom-20 left-3 right-3 md:bottom-auto md:right-auto z-[65] max-h-[75dvh] overflow-y-auto bg-white dark:bg-slate-950 border border-slate-200/90 dark:border-slate-700 shadow-popover dark:shadow-2xl rounded-2xl md:rounded-xl p-3.5 md:p-2.5 text-left animate-popover"
          >
            <div className="text-[11px] uppercase font-bold text-slate-500 dark:text-slate-400 mb-2 px-1 flex items-center justify-between">
              <span>
                {showSosPanel ? `🚨 S.O.S. Reemplazo Día ${day}` : `Día ${day} • Seleccionar Turno`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowSosPanel(false);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {!showSosPanel ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-1 gap-1.5 md:gap-1">
                  {(Object.keys(SHIFTS) as ShiftCode[]).map((code) => {
                    const item = SHIFTS[code];
                    const isSelected = code === shift;

                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          onUpdateShift(employeeId, day, code);
                          setIsOpen(false);
                        }}
                        className={`flex items-center justify-between px-2.5 py-2 md:py-1.5 rounded-lg text-xs transition-all duration-150 ${
                          isSelected
                            ? 'bg-sky-600 text-white font-bold shadow-xs'
                            : 'hover:bg-slate-100/90 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-black border ${item.badgeBg}`}
                          >
                            {code}
                          </span>
                          <span className="font-semibold">{item.shortLabel}</span>
                        </div>
                        <span className="text-[10px] opacity-75 hidden sm:inline tabular-nums">
                          {item.timeRange}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Botón Protocolo SOS de Ausencia de Último Momento (Reemplazo Express 1-Click) */}
                {isWorkShift && onFindEmergencyReplacements && onApplyEmergencyReplacement && (
                  <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={handleOpenSos}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-[11px] font-extrabold shadow-xs transition-all active:scale-95"
                    >
                      <Siren className="w-3.5 h-3.5" />
                      <span>S.O.S. Cubrir Ausencia (1-Click)</span>
                    </button>
                  </div>
                )}

                {dayAlert && (
                  <div className="mt-2.5 pt-2 text-[10px] text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 p-2 rounded-lg border border-rose-200 dark:border-rose-900/50">
                    <span className="font-bold block text-rose-700 dark:text-rose-400">
                      {dayAlert.title}
                    </span>
                    <span>{dayAlert.message}</span>
                  </div>
                )}
              </>
            ) : (
              /* Vista Top 3 Candidatos de Reemplazo Legal 1-Click */
              <div className="space-y-2 text-xs">
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug px-1">
                  Reemplazos en Franco con <strong>≥ 12h descanso</strong>, licencias vigentes y sin superar 6 días continuos:
                </p>

                {sosCandidates.length === 0 ? (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300">
                    No hay compañeros de Franco que cumplan el 100% de las pausas legales de 12h y licencias al día en esta fecha.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {sosCandidates.map((cand, idx) => (
                      <button
                        key={cand.employee.id}
                        type="button"
                        onClick={() => {
                          if (onApplyEmergencyReplacement) {
                            onApplyEmergencyReplacement(
                              employeeId,
                              cand.employee.id,
                              day,
                              shift
                            );
                          }
                          setIsOpen(false);
                          setShowSosPanel(false);
                        }}
                        className="w-full p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-emerald-950/40 border border-slate-200/90 hover:border-emerald-400 dark:border-slate-800 text-left transition-all group"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300 truncate">
                            #{idx + 1} {cand.employee.nombre} {cand.employee.apellido}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold flex items-center gap-0.5 shrink-0">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            100% Legal
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          <span>
                            {cand.totalHorasMes} hs • {cand.totalFrancosMes} francos
                          </span>
                          <span className="font-bold text-sky-600 dark:text-sky-400 flex items-center gap-0.5">
                            <CheckCircle2 className="w-3 h-3" />
                            Asignar {shift}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowSosPanel(false)}
                  className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold"
                >
                  ← Volver a selección de turno
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

const areCellPropsEqual = (prevProps: MatrixCellProps, nextProps: MatrixCellProps): boolean => {
  return (
    prevProps.shift === nextProps.shift &&
    prevProps.day === nextProps.day &&
    prevProps.employeeId === nextProps.employeeId &&
    prevProps.isWeekend === nextProps.isWeekend &&
    prevProps.dataTour === nextProps.dataTour &&
    prevProps.paintBrushShift === nextProps.paintBrushShift &&
    prevProps.onPaintStart === nextProps.onPaintStart &&
    prevProps.onPaintEnter === nextProps.onPaintEnter &&
    prevProps.dayAlert?.id === nextProps.dayAlert?.id &&
    prevProps.dayAlert?.severity === nextProps.dayAlert?.severity &&
    prevProps.dayAlert?.message === nextProps.dayAlert?.message &&
    prevProps.onUpdateShift === nextProps.onUpdateShift &&
    prevProps.onFindEmergencyReplacements === nextProps.onFindEmergencyReplacements &&
    prevProps.onApplyEmergencyReplacement === nextProps.onApplyEmergencyReplacement
  );
};

export const MatrixCell = React.memo(MatrixCellBase, areCellPropsEqual);


