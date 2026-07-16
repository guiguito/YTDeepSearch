# Recent Changes

## Model Selection Feature

### 1. **AppContext Updates**
- Added `selectedModel` state to track the current AI model (Gemini 2.5 Flash or Pro)
- Added `setSelectedModel` function to update the selected model
- Exported `AVAILABLE_MODELS` constant with model configurations
- Exported `ModelId` type for type safety

### 2. **Header Component**
- Created a new global `Header` component (`components/Header.tsx`)
- Includes a dropdown menu to switch between Gemini 2.5 Flash and Gemini 2.5 Pro
- Shows model icon and description in the dropdown
- Integrated navigation links to Dashboard, Generate, and Chat pages
- Sticky header that stays visible when scrolling

### 3. **AI Configuration Updates**
- Modified `lib/ai/config.ts` to accept optional `modelId` parameter
- `getModel(modelId)` now dynamically returns the appropriate model reference
- **Using Gemini 2.5 models via Google AI API**:
  - `gemini-2.5-flash` → uses `googleai/gemini-flash-latest` (Gemini 2.5 Flash)
  - `gemini-2.5-pro` → uses `googleai/gemini-2.5-pro` (Gemini 2.5 Pro)
  - Model references use `googleai/` prefix which Genkit converts to `models/` for the API
- Added backward compatibility with `getDefaultModel()` function

### 4. **API Integration**
- Updated `/api/generate` route to accept `modelId` parameter
- Modified `generateContent()` function to use the selected model
- Model selection is now passed from the frontend to the backend

### 5. **UI Integration**
- Added Header component to all main pages:
  - Dashboard (`app/dashboard/page.tsx`)
  - Generate (`app/generate/page.tsx`)
  - Chat (`app/chat/page.tsx`)
- Adjusted sticky positioning to account for the new header

## Export Functionality Improvements

### 1. **Export Utilities**
- Created `lib/utils/exportUtils.ts` with three export functions:
  - `exportToMarkdown()` - Downloads content as .md file
  - `exportToPDF()` - Converts markdown to PDF using jsPDF
  - `exportToDocx()` - Converts markdown to DOCX using docx library

### 2. **Libraries Installed**
- `jspdf` - PDF generation
- `html2canvas` - HTML to canvas conversion (for future use)
- `docx` - DOCX document generation
- `markdown-it` - Markdown parsing
- `@types/markdown-it` - TypeScript types
- `@radix-ui/react-dropdown-menu` - Dropdown menu component

### 3. **Generate Page Updates**
- Replaced placeholder alerts with actual export functionality
- All three export buttons (MD, PDF, DOCX) now work properly
- Exports include the topic/content type name in the filename
- Content can be exported in either edit or preview mode

### 4. **Export Features**
- **Markdown Export**: Clean markdown files with optional title
- **PDF Export**: Formatted PDF with title, proper pagination, and line wrapping
- **DOCX Export**: Professional Word documents with:
  - Proper heading levels
  - Bold and italic text support
  - Bullet points and numbered lists
  - Appropriate spacing and formatting

## UI Components Added

### 1. **Dropdown Menu Component**
- Created `components/ui/dropdown-menu.tsx` using Radix UI
- Supports radio groups for single selection
- Includes proper styling and animations
- Accessible keyboard navigation

### 2. **Header Styling**
- Gradient text for branding
- Responsive design (hides text on mobile, shows icons)
- Backdrop blur effect for modern look
- Proper z-index for layering

## How to Use

### Switching Models
1. Look for the model selector button in the top-right corner of any page
2. Click to open the dropdown menu
3. Select either "⚡ Gemini 2.5 Flash" (faster) or "🧠 Gemini 2.5 Pro" (more capable)
4. The selection persists across pages during your session

### Exporting Content
1. Generate content on the Generate page
2. Click any of the export buttons in the header:
   - **MD** - Download as Markdown
   - **PDF** - Download as PDF
   - **DOCX** - Download as Word document
3. Files are automatically named based on your topic

## Technical Notes

- All changes are TypeScript-safe with proper typing
- Model selection is stored in React context for global access
- Export functions handle edge cases (empty content, special characters)
- PDF generation uses text-based approach for simplicity and speed
- DOCX generation parses markdown and creates properly formatted documents