import { ExecutiveReportAnalytics } from './reportAnalytics';

export type PdfReportScope = 'COMPLETO' | 'RRHH_LEGAL' | 'FLOTA_TALLER';

export async function exportExecutivePdfReport(
  analytics: ExecutiveReportAnalytics,
  scope: PdfReportScope = 'COMPLETO'
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTableModule = await import('jspdf-autotable');
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const emissionDate = new Date().toLocaleString('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  const scopeTitle =
    scope === 'COMPLETO'
      ? 'Informe Ejecutivo Integral'
      : scope === 'RRHH_LEGAL'
      ? 'Informe de RR.HH., Turnos y Cumplimiento Legal LCT'
      : 'Informe de Flota, TrackMe y Taller Mecánico';

  // Encabezado Corporativo
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('TurnoSmart Enterprise', 14, 13);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(`${scopeTitle} • Período: ${analytics.monthLabel}`, 14, 20);
  doc.text(`Emitido: ${emissionDate}`, pageWidth - 14, 20, { align: 'right' });

  let cursorY = 38;

  // Resumen KPI
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Resumen Ejecutivo del Período', 14, cursorY);
  cursorY += 4;

  const kpiRows: string[][] = [
    [
      'Personal Activo',
      `${analytics.totalOperativos} trabajadores`,
      'Cumplimiento Legal',
      `${analytics.auditSummary.totalCompliant}/${analytics.auditSummary.totalEmployees} en regla (${analytics.auditSummary.totalViolations} infracciones)`,
    ],
    [
      'Carga Horaria Total',
      `${analytics.totalHorasMes} hs (prom. ${analytics.promedioHorasPorPersona} hs/pers.)`,
      'Lectura Diagrama',
      `${analytics.lecturasConfirmadas}/${analytics.totalOperativos} confirmados (${analytics.tasaLecturaPct}%)`,
    ],
    [
      'Flota Monitoreada',
      `${analytics.fleetStats.totalUnidades} coches (demora prom. +${analytics.fleetStats.demoraPromedioMin} min)`,
      'TrackMe & Taller',
      `${analytics.fleetStats.totalKmTrackMe} km | ${analytics.workshopStats.abiertas + analytics.workshopStats.enReparacion} órdenes abiertas`,
    ],
  ];

  autoTable(doc, {
    startY: cursorY,
    head: [['Indicador', 'Valor', 'Indicador', 'Valor']],
    body: kpiRows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontStyle: 'bold' },
  });

  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 8;

  // Bloque RR.HH. & Legal
  if (scope === 'COMPLETO' || scope === 'RRHH_LEGAL') {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('1. Carga Horaria, Francos y Estado Legal por Trabajador', 14, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      head: [['Legajo', 'Trabajador', 'Puesto', 'Horas', 'Francos', 'M/T/N', 'Legal', 'Lectura']],
      body: analytics.staffRows.map((r) => [
        r.legajo,
        r.nombreCompleto,
        r.puestoLabel,
        `${r.totalHoras}h`,
        `${r.francosAsignados}/${r.francosRequeridos}`,
        `${r.turnosM}/${r.turnosT}/${r.turnosN}`,
        r.estadoLegal === 'OK' ? 'OK' : r.estadoLegal === 'WARNING' ? 'Alerta' : 'Infracción',
        r.lecturaConfirmada ? 'Sí' : 'Pend.',
      ]),
      theme: 'striped',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 8;

    if (analytics.urgentDocs.length > 0) {
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(`2. Documentación Vencida o Por Vencer (${analytics.urgentDocs.length})`, 14, cursorY);
      cursorY += 3;

      autoTable(doc, {
        startY: cursorY,
        head: [['Trabajador', 'Legajo', 'Documento', 'Vencimiento', 'Estado']],
        body: analytics.urgentDocs.map((d) => [
          d.empleado,
          d.legajo,
          d.documento,
          d.vencimiento,
          d.estado === 'VENCIDO'
            ? `VENCIDO (${Math.abs(d.diasRestantes)}d)`
            : `Vence en ${d.diasRestantes}d`,
        ]),
        theme: 'grid',
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [225, 29, 72], textColor: 255 },
      });

      cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 8;
    }
  }

  // Bloque Flota, TrackMe & Taller
  if (scope === 'COMPLETO' || scope === 'FLOTA_TALLER') {
    if (cursorY > 230) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Flota, Telemetría TrackMe y Demoras por Interno', 14, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      head: [['Interno', 'Patente', 'Estado', 'Demora', 'Km TrackMe', 'Adherencia', 'Ubicación']],
      body: analytics.fleetRows.map((f) => [
        f.interno,
        f.patente,
        f.estado,
        `+${f.demoraMinutos} min`,
        f.kmTrackMe !== undefined ? `${f.kmTrackMe} km` : '—',
        f.adherenciaPct !== undefined ? `${f.adherenciaPct}%` : '—',
        f.tramoActual,
      ]),
      theme: 'striped',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [5, 150, 105], textColor: 255 },
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 8;

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Resumen de Taller por Sistema Mecánico', 14, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      head: [['Sistema Mecánico', 'Total Órdenes', 'Abiertas / En Reparación', 'Resueltas']],
      body: analytics.workshopStats.bySystem.map((s) => [
        s.label,
        String(s.total),
        String(s.abiertas),
        String(s.resueltas),
      ]),
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [217, 119, 6], textColor: 255 },
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 8;
    if (cursorY > 235) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Contrastación Teórico Histórico vs. Real (${analytics.seasonalComparison.season.label})`,
      14,
      cursorY
    );
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      head: [['Unidad', 'Teórico Viejo', 'Real Medido', 'Sugerido Época', 'Brecha', 'Estado']],
      body: analytics.seasonalComparison.comparisons.map((c) => [
        c.interno,
        `${c.teoricoHistoricoMin} min`,
        `${c.realMedidoMin} min`,
        `${c.sugeridoEstacionalMin} min`,
        `+${c.brechaMin}m (${c.brechaPct}%)`,
        c.status === 'SUBESTIMADO_CRONICO'
          ? 'Desactualizado'
          : c.status === 'AJUSTE_LEVE'
          ? 'Ajuste Leve'
          : 'En Rango',
      ]),
      theme: 'striped',
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [79, 70, 229], textColor: 255 },
    });
  }

  const fileSuffix =
    scope === 'COMPLETO' ? 'Ejecutivo' : scope === 'RRHH_LEGAL' ? 'RRHH_Legal' : 'Flota_Taller';
  doc.save(`Informe_TurnoSmart_${fileSuffix}_${analytics.year}_${analytics.month}.pdf`);
}
