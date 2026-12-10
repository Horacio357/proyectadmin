import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  X,
  Sparkles,
  CheckCheck,
  Smartphone,
  ShieldCheck,
  Zap,
  ExternalLink,
  RefreshCw,
  Calendar,
  MessageSquare,
  Radio,
  Trash2,
} from 'lucide-react';
import { Employee } from '../../types';
import { MONTH_NAMES } from '../../data/constants';
import {
  CopilotAction,
  CopilotSuggestedButton,
  TelegramBotInfo,
} from '../../services/aiCopilotService';

export interface CopilotChatMessage {
  id: string;
  sender: 'USER' | 'BOT';
  senderLabel?: string;
  viaTelegram?: boolean;
  text: string;
  timestamp: string;
  executedAction?: CopilotAction;
  suggestedButtons?: CopilotSuggestedButton[];
}

interface TelegramCopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: Employee;
  year: number;
  month: number;
  daysInMonth: number;
  referenceDay: number;
  onChangeReferenceDay: (day: number) => void;
  messages: CopilotChatMessage[];
  isProcessing: boolean;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
  telegramToken: string;
  isTelegramLive: boolean;
  telegramBotInfo: TelegramBotInfo | null;
  telegramError: string | null;
  onConnectTelegram: (token: string) => Promise<void>;
  onDisconnectTelegram: () => void;
}

export const TelegramCopilotDrawer: React.FC<TelegramCopilotDrawerProps> = ({
  isOpen,
  onClose,
  currentUser,
  year,
  month,
  daysInMonth,
  referenceDay,
  onChangeReferenceDay,
  messages,
  isProcessing,
  onSendMessage,
  onClearChat,
  telegramToken,
  isTelegramLive,
  telegramBotInfo,
  telegramError,
  onConnectTelegram,
  onDisconnectTelegram,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'chat' | 'telegram'>('chat');
  const [inputText, setInputText] = useState('');
  const [tokenInput, setTokenInput] = useState(telegramToken);
  const [connectingTg, setConnectingTg] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTokenInput(telegramToken);
  }, [telegramToken]);

  useEffect(() => {
    if (isOpen && activeSubTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, activeSubTab]);

  if (!isOpen) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';

  const quickPrompts = isSuperAdmin
    ? [
        {
          label: `📋 ¿A quién le toca hoy (Día ${referenceDay})?`,
          prompt: `¿A quién le toca ir hoy día ${referenceDay}?`,
        },
        {
          label: '🚨 Faltó Benítez, buscar S.O.S.',
          prompt: `Faltó Benítez el día ${referenceDay}, buscame reemplazo`,
        },
        {
          label: '✨ Acomodame estos horarios',
          prompt: 'Acomodame estos horarios sin infracciones',
        },
        {
          label: '🔄 Gómez a Tarde el día 12',
          prompt: 'Pasalo a Gómez a turno tarde el día 12',
        },
        {
          label: '🚦 Estado de tránsito y relevos',
          prompt: '¿Cómo está el tránsito y los relevos?',
        },
        {
          label: '📊 Parte Diario Ejecutivo',
          prompt: 'Dame el parte diario',
        },
        {
          label: '👤 Alta chofer por chat',
          prompt: 'Alta chofer Juan Pérez legajo C-210 turno mañana tel 3815551234',
        },
        {
          label: '✏️ Editar turno habitual',
          prompt: 'Editar a Gómez turno tarde',
        },
      ]
    : [
        {
          label: '🗓️ ¿Qué turno y coche me toca?',
          prompt: '¿Qué turno me toca?',
        },
        {
          label: `🏖️ Pedir franco el día ${Math.min(daysInMonth, referenceDay + 5)}`,
          prompt: `Pedir franco el día ${Math.min(daysInMonth, referenceDay + 5)} por trámite personal`,
        },
        {
          label: '🔧 Reportar falla mecánica a Taller',
          prompt: 'Reportar falla en Interno 102: ruido en freno delantero',
        },
        {
          label: `📋 ¿Quiénes trabajan hoy (Día ${referenceDay})?`,
          prompt: `¿A quién le toca ir hoy día ${referenceDay}?`,
        },
      ];

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isProcessing) return;
    onSendMessage(inputText.trim());
    setInputText('');
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    setConnectingTg(true);
    try {
      await onConnectTelegram(tokenInput.trim());
    } finally {
      setConnectingTg(false);
    }
  };

  const renderFormattedLine = (line: string, idx: number) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <p key={idx} className={`${line.trim() === '' ? 'h-1.5' : 'leading-relaxed'}`}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={pIdx} className="font-extrabold text-slate-900 dark:text-white">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
      </p>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Copiloto IA Operativo y Bot de Telegram"
      className="fixed inset-0 z-[72] flex justify-end bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-xs animate-backdrop"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#eef3f8] dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col justify-between shadow-2xl animate-modal-panel text-xs"
      >
        {/* Cabecera Estilo Telegram Enterprise */}
        <div className="bg-gradient-to-r from-[#0088cc] via-sky-600 to-indigo-700 text-white p-4 shadow-md shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-sm shrink-0 relative">
                <Send className="w-5 h-5 text-white -rotate-12" />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-sky-700 ${
                    isTelegramLive ? 'bg-emerald-400 animate-pulse' : 'bg-sky-300'
                  }`}
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                    Copiloto IA & Telegram Bot
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold tracking-wide shrink-0">
                    {isTelegramLive && telegramBotInfo
                      ? `🟢 @${telegramBotInfo.username}`
                      : '⚡ En Vivo'}
                  </span>
                </div>
                <p className="text-[11px] text-sky-100 truncate">
                  {isTelegramLive && telegramBotInfo
                    ? 'Sincronizado en tiempo real con la app de Telegram'
                    : `Asistente Operativo • ${MONTH_NAMES[month - 1]} ${year}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onClearChat}
                title="Limpiar historial de conversación"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                title="Cerrar Copiloto"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sub-pestañas: Chat Operativo vs Conexión Bot Telegram */}
          <div className="grid grid-cols-2 gap-1.5 mt-3 bg-slate-950/25 p-1 rounded-xl border border-white/15">
            <button
              type="button"
              onClick={() => setActiveSubTab('chat')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg font-bold text-xs transition-all ${
                activeSubTab === 'chat'
                  ? 'bg-white text-sky-900 shadow-xs'
                  : 'text-sky-100 hover:bg-white/10'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat Operativo IA</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('telegram')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg font-bold text-xs transition-all ${
                activeSubTab === 'telegram'
                  ? 'bg-white text-sky-900 shadow-xs'
                  : 'text-sky-100 hover:bg-white/10'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>
                Telegram Bot {isTelegramLive ? '🟢' : '(Vincular)'}
              </span>
            </button>
          </div>
        </div>

        {activeSubTab === 'chat' ? (
          <>
            {/* Barra de Día Operativo de Referencia ("Hoy") */}
            <div className="bg-white/95 dark:bg-slate-900/95 border-b border-slate-200/80 dark:border-slate-800 px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Día de referencia ("Hoy"):</span>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={referenceDay}
                  onChange={(e) => onChangeReferenceDay(Number(e.target.value))}
                  className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-extrabold text-slate-900 dark:text-white cursor-pointer"
                >
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      Día {d} de {MONTH_NAMES[month - 1]}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-bold">
                  {currentUser.nombre} ({currentUser.role === 'SUPER_ADMIN' ? 'Gerente' : currentUser.puesto})
                </span>
              </div>
            </div>

            {/* Historial de Mensajes Estilo Telegram */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {messages.map((msg) => {
                const isUser = msg.sender === 'USER';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 shadow-sm border ${
                        isUser
                          ? 'bg-[#0088cc] text-white border-[#0077b5] rounded-br-none'
                          : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200/90 dark:border-slate-800 rounded-bl-none'
                      }`}
                    >
                      {/* Etiqueta si el mensaje llegó desde un celular vía Telegram */}
                      {msg.viaTelegram && (
                        <div
                          className={`flex items-center gap-1 text-[10px] font-extrabold mb-1 pb-1 border-b ${
                            isUser
                              ? 'text-sky-100 border-white/20'
                              : 'text-sky-600 dark:text-sky-400 border-slate-100 dark:border-slate-800'
                          }`}
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>
                            {isUser
                              ? `📱 Recibido desde Telegram (${msg.senderLabel || 'Celular'})`
                              : '📲 Respuesta enviada a Telegram'}
                          </span>
                        </div>
                      )}

                      {/* Badge de Acción Ejecutada en Vivo sobre la Matriz/Flota */}
                      {msg.executedAction && (
                        <div className="mb-2 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[10px] font-extrabold flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Acción ejecutada automáticamente en TurnoSmart</span>
                        </div>
                      )}

                      {/* Texto del Mensaje */}
                      <div className="space-y-0.5 text-xs">
                        {msg.text.split('\n').map((line, lIdx) =>
                          isUser ? (
                            <p key={lIdx} className="leading-relaxed">
                              {line}
                            </p>
                          ) : (
                            renderFormattedLine(line, lIdx)
                          )
                        )}
                      </div>

                      {/* Hora y Tilde Doble Estilo Telegram */}
                      <div
                        className={`flex items-center justify-end gap-1 text-[9px] mt-1 ${
                          isUser ? 'text-sky-100' : 'text-slate-400'
                        }`}
                      >
                        <span className="tabular-nums">{msg.timestamp}</span>
                        <CheckCheck className="w-3 h-3" />
                      </div>
                    </div>

                    {/* Botones Inline Interactivos estilo Telegram Bot */}
                    {!isUser && msg.suggestedButtons && msg.suggestedButtons.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[92%]">
                        {msg.suggestedButtons.map((btn, bIdx) => (
                          <button
                            key={bIdx}
                            type="button"
                            onClick={() => onSendMessage(btn.promptToSend)}
                            className="px-2.5 py-1.5 rounded-xl bg-white/95 hover:bg-sky-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-sky-700 dark:text-sky-300 border border-sky-200/90 dark:border-sky-800/80 font-bold text-[11px] shadow-xs transition-all active:scale-95 text-left"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {isProcessing && (
                <div className="flex items-start">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl rounded-bl-none px-4 py-2.5 text-xs text-slate-500 flex items-center gap-2 shadow-xs">
                    <Sparkles className="w-3.5 h-3.5 text-sky-500 animate-spin" />
                    <span>Procesando consulta y auditando matriz...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Chips de Comandos Rápidos + Caja de Texto */}
            <div className="bg-white dark:bg-slate-900 border-t border-slate-200/90 dark:border-slate-800 p-3 space-y-2.5 pb-safe-bottom shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {quickPrompts.map((qp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSendMessage(qp.prompt)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-sky-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 font-bold text-[11px] whitespace-nowrap transition-all active:scale-95 shrink-0"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder='Ej: "¿A quién le toca ir hoy?" o "Pasalo a Gómez a tarde el día 12"...'
                  className="flex-1 bg-slate-100 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isProcessing}
                  className="p-2.5 rounded-2xl bg-[#0088cc] hover:bg-sky-600 text-white shadow-md shadow-sky-600/20 disabled:opacity-40 transition-all active:scale-95 shrink-0"
                  title="Enviar mensaje al Copiloto"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </>
        ) : (
          /* PESTAÑA 2: VINCULAR BOT REAL DE TELEGRAM (@BotFather) */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-white dark:bg-slate-900">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50/70 dark:from-sky-950/40 dark:to-indigo-950/30 border border-sky-200/80 dark:border-sky-800/70 space-y-2">
              <div className="flex items-center gap-2">
                <Radio className={`w-5 h-5 ${isTelegramLive ? 'text-emerald-600 animate-pulse' : 'text-sky-600'}`} />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Puente Bidireccional en Vivo con Telegram Bot API
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Conecta tu propio Bot de Telegram para que el Gerente, Inspectores o Choferes escriban desde la app de <strong>Telegram en su celular</strong> (ej. <em>"¿A quién le toca ir hoy?"</em>, <em>"Faltó Benítez"</em> o <em>"Acomodame los horarios"</em>) y vean cómo TurnoSmart actualiza la matriz y les responde al teléfono en tiempo real.
              </p>
            </div>

            {isTelegramLive && telegramBotInfo ? (
              <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-xl bg-emerald-600 text-white">
                      <ShieldCheck className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="font-extrabold text-sm text-emerald-950 dark:text-emerald-100">
                        Bot Conectado: {telegramBotInfo.firstName}
                      </p>
                      <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
                        @{telegramBotInfo.username} (ID: {telegramBotInfo.id})
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold animate-pulse">
                    ONLINE
                  </span>
                </div>

                <p className="text-xs text-emerald-800 dark:text-emerald-200">
                  ✅ TurnoSmart está escuchando mensajes entrantes de <strong>@{telegramBotInfo.username}</strong> en tiempo real. Ábrelo en tu celular o Telegram Web y envíale cualquier consulta o comando operativo.
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={`https://t.me/${telegramBotInfo.username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0088cc] hover:bg-sky-600 text-white font-extrabold text-xs shadow-sm transition-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir @{telegramBotInfo.username} en Telegram</span>
                  </a>

                  <button
                    type="button"
                    onClick={onDisconnectTelegram}
                    className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50 dark:bg-slate-800 text-rose-600 border border-rose-200 dark:border-rose-800 font-bold text-xs transition-all"
                  >
                    Desconectar Bot
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConnectSubmit} className="space-y-3">
                <div>
                  <label className="block font-extrabold text-slate-800 dark:text-slate-200 mb-1">
                    Token del Bot de Telegram (generado con @BotFather):
                  </label>
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Ej: 7123456789:AAHxyz1234567890abcdefghijklmnop"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  />
                </div>

                {telegramError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                    ⚠️ {telegramError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!tokenInput.trim() || connectingTg}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#0088cc] hover:bg-sky-600 text-white font-extrabold text-xs shadow-md shadow-sky-600/20 disabled:opacity-40 transition-all active:scale-98"
                >
                  {connectingTg ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verificando Token con api.telegram.org...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Verificar y Activar Bot de Telegram en Vivo</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Guía rápida paso a paso para crear el bot en 30 segundos */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <h4 className="font-extrabold text-slate-900 dark:text-white text-xs">
                ¿Cómo obtener un Token gratuito en 30 segundos?
              </h4>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-600 dark:text-slate-400 text-[11px]">
                <li>
                  Abre Telegram y busca el bot oficial verificado{' '}
                  <a
                    href="https://t.me/BotFather"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-600 dark:text-sky-400 font-bold hover:underline"
                  >
                    @BotFather
                  </a>
                  .
                </li>
                <li>
                  Envía el comando <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono">/newbot</code> y elige un nombre (ej. <em>TurnoSmart Tucumán</em>) y un usuario terminado en <code>bot</code>.
                </li>
                <li>
                  Copia el <strong>HTTP API Token</strong> que te entrega <code>@BotFather</code> y pégalo arriba.
                </li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
