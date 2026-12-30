// Small files of an invented world, as other programs write them, for the self-test.

const bytes = (text: string) => new TextEncoder().encode(text);

/** A page of a PDF: each line with its size, and whether it is bold. */
export type Line = [text: string, size: number, bold?: boolean];

/** A PDF with the letters that Turkish needs besides those of Western Europe. */
export function pdfOf(pages: Line[][]): File {
  const more = ["Gbreve", "gbreve", "Idotaccent", "dotlessi", "Scedilla", "scedilla"];
  const codes = new Map([..."ĞğİıŞş"].map((letter, i) => [letter, 208 + i]));
  const inHex = (text: string) => [...text].map((c) => (codes.get(c) ?? c.charCodeAt(0)).toString(16).padStart(2, "0")).join("");
  const font = (name: string) =>
    `<</Type/Font/Subtype/Type1/BaseFont/${name}/Encoding<</Type/Encoding/BaseEncoding/WinAnsiEncoding/Differences[208/${more.join("/")}]>>>>`;
  const first = 5;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${first + 2 * i} 0 R`).join(" ")}]>>`,
    font("Helvetica"),
    font("Helvetica-Bold"),
    ...pages.flatMap((lines, i) => {
      let y = 780;
      const text = lines.map(([line, size, bold]) => `BT /F${bold ? 2 : 1} ${size} Tf 60 ${(y -= size * 1.4 + (size > 11 ? 8 : 0))} Td <${inHex(line)}> Tj ET`).join("\n");
      return [
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents ${first + 2 * i + 1} 0 R/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>>>`,
        `<</Length ${text.length}>>stream\n${text}\nendstream`,
      ];
    }),
  ];
  let file = "%PDF-1.4\n";
  const starts = objects.map((object, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj${object}endobj\n`;
    return at;
  });
  const table = starts.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
  const count = objects.length + 1;
  file += `xref\n0 ${count}\n0000000000 65535 f \n${table}trailer<</Size ${count}/Root 1 0 R>>\nstartxref\n${file.length}\n%%EOF`;
  return new File([file], "Notes.pdf", { type: "application/pdf" });
}

/** A Word file: each paragraph with its style. */
export async function wordOf(paragraphs: [text: string, style?: string][]): Promise<File> {
  const inside = paragraphs.map(([text, style]) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t>${text}</w:t></w:r></w:p>`);
  const space = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const styles = [1, 2, 3].map((n) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/></w:style>`);
  const parts: [string, string][] = [
    ["word/styles.xml", `<w:styles ${space}>${styles.join("")}</w:styles>`],
    ["word/document.xml", `<w:document ${space}><w:body>${inside.join("")}</w:body></w:document>`],
  ];
  const numbers = (...values: [value: number, size: 2 | 4][]) => {
    const view = new DataView(new ArrayBuffer(values.reduce((sum, [, size]) => sum + size, 0)));
    let at = 0;
    for (const [value, size] of values) {
      if (size === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value, true);
      at += size;
    }
    return new Uint8Array(view.buffer);
  };
  const [files, list]: [Uint8Array<ArrayBuffer>[], Uint8Array<ArrayBuffer>[]] = [[], []];
  const sizeOf = (all: Uint8Array[]) => all.reduce((sum, one) => sum + one.length, 0);
  for (const [name, text] of parts) {
    const packed = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
    const about: [number, 2 | 4][] = [[20, 2], [0, 2], [8, 2], [0, 4], [0, 4], [packed.length, 4], [bytes(text).length, 4], [name.length, 2], [0, 2]];
    list.push(numbers([0x02014b50, 4], [20, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [sizeOf(files), 4]), bytes(name));
    files.push(numbers([0x04034b50, 4], ...about), bytes(name), packed);
  }
  const end = numbers([0x06054b50, 4], [0, 4], [parts.length, 2], [parts.length, 2], [sizeOf(list), 4], [sizeOf(files), 4], [0, 2]);
  return new File([...files, ...list, end], "Notes.docx");
}
