/**
 * The print stylesheet of the order documents (`PrintDocument` renders it in a `<style>`): A4,
 * 14 mm margins, black on white whatever the admin theme, no toolbar, rows that never split
 * across pages. Kept out of `globals.css` so `@page` only applies to this route.
 */
export const PRINT_CSS = `
@page { size: A4; margin: 14mm; }
@media print {
  html, body { background: #fff !important; color: #000 !important; }
  .gd-print-toolbar { display: none !important; }
  .gd-print-page { min-height: 0 !important; padding: 0 !important; background: #fff !important; }
  .gd-print-sheet {
    max-width: none !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    background: #fff !important;
    color: #000 !important;
  }
  .gd-print-sheet * { color: #000 !important; border-color: #000 !important; background-color: transparent !important; }
  .gd-print-sheet tr, .gd-print-sheet .gd-keep { break-inside: avoid; page-break-inside: avoid; }
  .gd-print-sheet thead { display: table-header-group; }
  .gd-print-sheet a { text-decoration: none; }
}
`;
