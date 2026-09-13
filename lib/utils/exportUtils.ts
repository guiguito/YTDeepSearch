import jsPDF from 'jspdf';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import type { CitationSource } from '@/types';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface ExportOptions {
  title?: string;
  filename?: string;
  sources?: CitationSource[];
}

/**
 * Appends a numbered Sources section so an exported file is self-contained —
 * the inline [n @ m:ss] citations are meaningless in a .docx or .pdf without it.
 * Markdown, so it flows through all three exporters unchanged.
 */
function withSources(content: string, sources?: CitationSource[]): string {
  if (!sources?.length) return content;

  const list = sources
    .map((s, i) => {
      const url = s.url || `https://www.youtube.com/watch?v=${s.videoId}`;
      const name = [s.title, s.channelName].filter(Boolean).join(' — ') || s.videoId;
      return `${i + 1}. ${name}\n   ${url}`;
    })
    .join('\n');

  return `${content}\n\n## Sources\n\n${list}\n`;
}

// Strip markdown syntax, keeping the text and its line structure.
// ponytail: regex-level, not a parser — fine for the PDF text dump. Swap in a
// real markdown AST walk if PDFs ever need real styling.
function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/^#{1,6}\s+/gm, '')          // headings
    .replace(/^\s*[-*+]\s+/gm, '• ')      // bullets
    .replace(/^\s*>\s?/gm, '')            // blockquotes
    .replace(/```[^\n]*\n?|`/g, '')       // code fences and inline code
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // links and images -> label
    .replace(/^\s*([-*_]\s*){3,}$/gm, '') // horizontal rules
    .replace(/\n\s*\n\s*\n+/g, '\n\n')    // collapse blank runs
    .trim();
}

// Parse markdown into structured content for DOCX
function parseMarkdownForDocx(markdown: string): Paragraph[] {
  const lines = markdown.split('\n');
  const paragraphs: Paragraph[] = [];
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    
    if (!trimmedLine) {
      // Add empty paragraph for spacing
      paragraphs.push(new Paragraph({
        children: [new TextRun({ text: '' })],
        spacing: { after: 200 },
      }));
      continue;
    }
    
    // Handle headers
    if (trimmedLine.startsWith('#')) {
      const level = trimmedLine.match(/^#+/)?.[0].length || 1;
      const text = trimmedLine.replace(/^#+\s*/, '');
      
      paragraphs.push(new Paragraph({
        text: text,
        heading: level === 1 ? HeadingLevel.HEADING_1 : 
                level === 2 ? HeadingLevel.HEADING_2 :
                level === 3 ? HeadingLevel.HEADING_3 : HeadingLevel.HEADING_4,
        spacing: { before: 400, after: 200 },
        border: level === 2 ? {
          bottom: {
            color: 'CCCCCC',
            space: 1,
            style: 'single',
            size: 6,
          },
        } : undefined,
      }));
      continue;
    }
    
    // Handle bullet points
    if (trimmedLine.startsWith('- ') || trimmedLine.startsWith('* ')) {
      const text = trimmedLine.replace(/^[-*]\s*/, '');
      paragraphs.push(new Paragraph({
        children: [
          new TextRun({ text: '• ' }),
          new TextRun({ text: text }),
        ],
        spacing: { after: 100 },
      }));
      continue;
    }
    
    // Handle numbered lists
    if (/^\d+\.\s/.test(trimmedLine)) {
      paragraphs.push(new Paragraph({
        children: [new TextRun({ text: trimmedLine })],
        spacing: { after: 100 },
      }));
      continue;
    }
    
    // Handle bold and italic text in regular paragraphs
    const children: TextRun[] = [];
    const parts = trimmedLine.split(/(\*\*.*?\*\*|\*.*?\*)/);
    
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**')) {
        // Bold text
        children.push(new TextRun({ 
          text: part.slice(2, -2), 
          bold: true 
        }));
      } else if (part.startsWith('*') && part.endsWith('*')) {
        // Italic text
        children.push(new TextRun({ 
          text: part.slice(1, -1), 
          italics: true 
        }));
      } else if (part.trim()) {
        // Regular text
        children.push(new TextRun({ text: part }));
      }
    }
    
    if (children.length === 0) {
      children.push(new TextRun({ text: trimmedLine }));
    }
    
    paragraphs.push(new Paragraph({
      children: children,
      spacing: { after: 150 },
    }));
  }
  
  return paragraphs;
}

export async function exportToPDF(content: string, options: ExportOptions = {}): Promise<void> {
  content = withSources(content, options.sources);
  const { title = 'Document', filename = 'document.pdf' } = options;
  
  const pdf = new jsPDF();
  const plainText = markdownToPlainText(content);
  
  // Add title with better styling
  pdf.setFontSize(22);
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(0, 0, 0);
  pdf.text(title, 20, 25);
  
  // Add separator line
  pdf.setLineWidth(0.5);
  pdf.setDrawColor(100, 100, 100);
  pdf.line(20, 30, 190, 30);
  
  // Add content with better formatting
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(40, 40, 40);
  
  const lines = pdf.splitTextToSize(plainText, 170);
  const pageHeight = pdf.internal.pageSize.height;
  let y = 45;
  
  for (let i = 0; i < lines.length; i++) {
    if (y > pageHeight - 25) {
      pdf.addPage();
      y = 25;
    }
    
    // Check if line looks like a header (starts with uppercase, short, ends without period)
    const line = lines[i].trim();
    if (line.length < 80 && line.length > 0 && /^[A-Z#]/.test(line) && !line.endsWith('.') && !line.endsWith(',')) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13);
      pdf.text(line, 20, y);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(11);
      y += 8;
    } else {
      pdf.text(line, 20, y);
      y += 6;
    }
  }
  
  // Download the PDF
  pdf.save(filename);
}

export async function exportToDocx(content: string, options: ExportOptions = {}): Promise<void> {
  content = withSources(content, options.sources);
  const { title = 'Document', filename = 'document.docx' } = options;
  
  const paragraphs = parseMarkdownForDocx(content);
  
  // Add title paragraph
  const titleParagraph = new Paragraph({
    children: [
      new TextRun({ 
        text: title, 
        bold: true, 
        size: 32 
      })
    ],
    heading: HeadingLevel.TITLE,
    spacing: { after: 400 },
  });
  
  const doc = new Document({
    sections: [{
      properties: {},
      children: [titleParagraph, ...paragraphs],
    }],
  });
  
  // Generate and download the document
  const blob = await Packer.toBlob(doc);
  
  // Create download link
  downloadBlob(blob, filename);
}

export async function exportToMarkdown(content: string, options: ExportOptions = {}): Promise<void> {
  content = withSources(content, options.sources);
  const { title, filename = 'document.md' } = options;
  
  let finalContent = content;
  
  // Add title if provided
  if (title) {
    finalContent = `# ${title}\n\n${content}`;
  }
  
  const blob = new Blob([finalContent], { type: 'text/markdown' });
  downloadBlob(blob, filename);
}