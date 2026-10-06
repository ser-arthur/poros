export type ExportMeta = { caseName: string; lines: string[]; link?: string };

const STYLE_PROPERTIES = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-opacity",
  "stroke-linejoin",
  "stroke-linecap",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-variant-numeric",
  "text-anchor",
  "dominant-baseline",
] as const;

const SVG_NS = "http://www.w3.org/2000/svg";

export function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inlineStyles(source: Element, target: Element): void {
  const computed = getComputedStyle(source);
  const declarations = STYLE_PROPERTIES.map((property) => {
    const value = computed.getPropertyValue(property);
    return value ? `${property}:${value}` : "";
  }).filter(Boolean);
  target.removeAttribute("class");
  target.removeAttribute("data-series");
  for (const attribute of Array.from(target.attributes)) {
    if (attribute.value.includes("var(")) target.removeAttribute(attribute.name);
  }
  if (declarations.length) target.setAttribute("style", declarations.join(";"));
  const sourceChildren = Array.from(source.children);
  const targetChildren = Array.from(target.children);
  sourceChildren.forEach((child, i) => {
    if (targetChildren[i]) inlineStyles(child, targetChildren[i]);
  });
}

let fontCss: Promise<string> | null = null;

async function toDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function embeddedFonts(): Promise<string> {
  if (fontCss) return fontCss;
  fontCss = (async () => {
    const rules: CSSFontFaceRule[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let list: CSSRuleList;
      try {
        list = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(list)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const family = rule.style.getPropertyValue("font-family");
        const range = rule.style.getPropertyValue("unicode-range");
        const weight = rule.style.getPropertyValue("font-weight");
        if (/IBM Plex/.test(family) && /U\+0+-FF\b|U\+0000-00FF/i.test(range) && /^(400|500)$/.test(weight.trim())) rules.push(rule);
      }
    }
    const faces = await Promise.all(
      rules.map(async (rule) => {
        const match = /url\(["']?([^"')]+\.woff2)["']?\)/.exec(rule.style.getPropertyValue("src"));
        if (!match) return "";
        try {
          const data = await toDataUrl(new URL(match[1], (rule.parentStyleSheet?.href ?? document.baseURI) || document.baseURI).href);
          return `@font-face{font-family:${rule.style.getPropertyValue("font-family")};font-weight:${rule.style.getPropertyValue("font-weight")};font-style:normal;src:url(${data}) format("woff2");}`;
        } catch {
          return "";
        }
      }),
    );
    return faces.join("");
  })();
  return fontCss;
}

type Placed = { x: number; y: number; width: number; height: number };

function place(element: Element, origin: DOMRect): Placed {
  const rect = element.getBoundingClientRect();
  return { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height };
}

export async function chartSvg(figure: HTMLElement, title: string, meta: ExportMeta): Promise<{ svg: string; width: number; height: number }> {
  const body = figure.querySelector<HTMLElement>(".figure-body") ?? figure;
  const origin = body.getBoundingClientRect();
  const styles = getComputedStyle(document.documentElement);
  const ground = styles.getPropertyValue("--ground").trim() || "#000";
  const ink = styles.getPropertyValue("--ink-1").trim() || "#fff";
  const muted = styles.getPropertyValue("--ink-3").trim() || "#888";
  const pad = 20;
  const head = 50;
  const parts: string[] = [];
  let bottom = 0;

  for (const canvas of Array.from(body.querySelectorAll("canvas"))) {
    const at = place(canvas, origin);
    bottom = Math.max(bottom, at.y + at.height);
    parts.push(`<image x="${at.x}" y="${at.y}" width="${at.width}" height="${at.height}" href="${canvas.toDataURL("image/png")}"/>`);
  }
  for (const svg of Array.from(body.querySelectorAll<SVGSVGElement>("svg[role=img]"))) {
    const at = place(svg, origin);
    bottom = Math.max(bottom, at.y + at.height);
    const clone = svg.cloneNode(true) as SVGSVGElement;
    inlineStyles(svg, clone);
    clone.setAttribute("x", String(at.x));
    clone.setAttribute("y", String(at.y));
    clone.setAttribute("width", String(at.width));
    clone.setAttribute("height", String(at.height));
    clone.removeAttribute("style");
    parts.push(new XMLSerializer().serializeToString(clone));
  }
  for (const element of Array.from(body.querySelectorAll<HTMLElement>("[data-export-text]"))) {
    const at = place(element, origin);
    const style = getComputedStyle(element);
    bottom = Math.max(bottom, at.y + at.height);
    const size = parseFloat(style.fontSize) || 12;
    parts.push(
      `<text x="${at.x}" y="${at.y + at.height / 2 + size * 0.35}" style="font-family:${escapeXml(style.fontFamily)};font-size:${size}px;font-weight:${style.fontWeight};fill:${style.color}">${escapeXml(element.textContent ?? "")}</text>`,
    );
  }

  const width = Math.ceil(origin.width + pad * 2);
  const footerTop = head + bottom + 18;
  const height = Math.ceil(footerTop + meta.lines.length * 16 + pad);
  const fonts = await embeddedFonts();
  const sans = "'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif";
  const footer = meta.lines
    .map(
      (line, i) => `<text x="${pad}" y="${footerTop + i * 16}" style="font-family:${escapeXml(sans)};font-size:11px;fill:${muted}">${escapeXml(line)}</text>`,
    )
    .join("");
  const svg =
    `<svg xmlns="${SVG_NS}" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<title>${escapeXml(title)}</title><defs><style>${fonts}</style></defs>` +
    `<rect width="100%" height="100%" fill="${ground}"/>` +
    `<text x="${pad}" y="${pad + 12}" style="font-family:${escapeXml(sans)};font-size:15px;font-weight:500;fill:${ink}">${escapeXml(title)}</text>` +
    `<text x="${pad}" y="${pad + 30}" style="font-family:${escapeXml(sans)};font-size:12px;fill:${muted}">${escapeXml(meta.caseName)}</text>` +
    `<g transform="translate(${pad} ${head})">${parts.join("")}</g>` +
    footer +
    `</svg>`;
  return { svg, width, height };
}

export async function svgToPng(svg: string, width: number, height: number, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The chart image could not be drawn."));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot draw the chart image.");
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The chart image is empty."))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function csvCell(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return /[",\n]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
}

export function tableCsv(table: HTMLTableElement, meta: ExportMeta): string {
  const lines: string[] = [];
  const caption = table.caption?.textContent?.trim();
  if (caption) lines.push(`# ${caption}`);
  lines.push(`# ${meta.caseName}`);
  for (const line of meta.lines) lines.push(`# ${line}`);
  if (meta.link) lines.push(`# Case link: ${meta.link}`);
  for (const row of Array.from(table.rows)) {
    lines.push(Array.from(row.cells, (cell) => csvCell(cell.textContent ?? "")).join(","));
  }
  return `${lines.join("\n")}\n`;
}
