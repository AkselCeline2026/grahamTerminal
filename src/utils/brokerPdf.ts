import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { parseStatementPages, type StatementCell } from './brokerImport';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function readBrokerPdf(file: File) {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    enableXfa: false,
    useWasm: false,
    useWorkerFetch: false,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 60) throw new Error('Ce PDF dépasse 60 pages. Exporte uniquement le relevé de positions.');
    const pages: StatementCell[][][] = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      const visualRows: { y: number; cells: StatementCell[] }[] = [];
      const items = content.items.flatMap((item) => {
        if (!('str' in item) || !item.str.trim()) return [];
        const [, , , , x, y] = item.transform;
        return [{ x, y, text: item.str.trim() }];
      }).sort((a, b) => b.y - a.y || a.x - b.x);

      for (const { y, x, text } of items) {
        const previous = visualRows.at(-1);
        if (previous && Math.abs(y - previous.y) <= 2.5) previous.cells.push({ x, text });
        else visualRows.push({ y, cells: [{ x, text }] });
      }
      pages.push(visualRows.map(({ cells }) => cells.sort((a, b) => a.x - b.x)));
      page.cleanup();
    }
    return parseStatementPages(pages);
  } finally {
    await task.destroy();
  }
}
