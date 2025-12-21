import Papa from 'papaparse';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { NameSuggestion, JobDetails } from '../store';

export function exportToCSV(suggestions: NameSuggestion[], filename: string): void {
  const data = suggestions.map((s) => ({
    Name: s.name,
    Domain: s.domain,
    Available: s.domainAvailable === true ? 'Yes' : s.domainAvailable === false ? 'No' : 'Unknown',
    Score: s.score ? `${Math.round(s.score * 100)}%` : '',
    Reasoning: s.reasoning || '',
  }));

  const csv = Papa.unparse(data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}-suggestions.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportToPDF(job: JobDetails, suggestions: NameSuggestion[]): void {
  const doc = new jsPDF();

  // Title
  doc.setFontSize(20);
  doc.text('AI Domain Finder - Business Name Suggestions', 14, 22);

  // Job details
  doc.setFontSize(12);
  doc.text(`Business Type: ${job.businessType}`, 14, 35);
  doc.text(`Industry: ${job.industry}`, 14, 42);
  doc.text(`Keywords: ${job.keywords.join(', ')}`, 14, 49);
  doc.text(`Generated: ${new Date(job.createdAt).toLocaleDateString()}`, 14, 56);

  // Table
  const tableData = suggestions.map((s) => [
    s.name,
    s.domain,
    s.domainAvailable === true ? 'Yes' : s.domainAvailable === false ? 'No' : 'Unknown',
    s.score ? `${Math.round(s.score * 100)}%` : '',
  ]);

  autoTable(doc, {
    startY: 65,
    head: [['Name', 'Domain', 'Available', 'Score']],
    body: tableData,
    headStyles: {
      fillColor: [14, 165, 233], // primary-500
      textColor: 255,
    },
    alternateRowStyles: {
      fillColor: [240, 249, 255], // primary-50
    },
    styles: {
      fontSize: 10,
    },
  });

  // Add reasoning as a second table if present
  const reasoningData = suggestions
    .filter((s) => s.reasoning)
    .map((s) => [s.name, s.reasoning || '']);

  if (reasoningData.length > 0) {
    const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 100;
    
    doc.setFontSize(14);
    doc.text('Reasoning', 14, finalY + 15);

    autoTable(doc, {
      startY: finalY + 20,
      head: [['Name', 'Reasoning']],
      body: reasoningData,
      headStyles: {
        fillColor: [14, 165, 233],
        textColor: 255,
      },
      styles: {
        fontSize: 9,
        cellWidth: 'wrap',
      },
      columnStyles: {
        0: { cellWidth: 40 },
        1: { cellWidth: 130 },
      },
    });
  }

  doc.save(`${job.businessType}-${job.industry}-suggestions.pdf`);
}
