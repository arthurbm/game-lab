/**
 * The engraving as a file. An exported picture cannot read the page's fonts, so
 * the ones it uses travel inside it.
 */

import { Data, Effect } from "effect";

import { PAPER } from "./inks";
import { SHEET } from "./layout";

export type ExportFormat = "png" | "svg";

export class ExportError extends Data.TaggedError("ExportError")<{
  cause: unknown;
}> {}

const attempt = <T>(run: () => Promise<T>) =>
  Effect.tryPromise({ catch: (cause) => new ExportError({ cause }), try: run });

/** Pixels per unit of the sheet: 2000 by 2600. */
const PNG_SCALE = 2;
const FAMILIES = ["Archivo Variable", "Azeret Mono Variable"];

interface FontFace {
  rule: CSSFontFaceRule;
  base: string;
}

const rulesOf = (sheet: CSSStyleSheet): CSSRule[] => {
  try {
    return [...sheet.cssRules];
  } catch {
    // A sheet from another origin, such as a browser extension's.
    return [];
  }
};

const facesIn = (rules: CSSRule[], base: string): FontFace[] =>
  rules.flatMap((rule): FontFace[] => {
    if (rule instanceof CSSFontFaceRule) {
      return [{ base, rule }];
    }
    if (rule instanceof CSSImportRule && rule.styleSheet) {
      const { styleSheet } = rule;
      return facesIn(rulesOf(styleSheet), styleSheet.href ?? base);
    }
    return rule instanceof CSSGroupingRule
      ? facesIn([...rule.cssRules], base)
      : [];
  });

const RANGE = /U\+(?<from>[\da-f]+)(?:-(?<to>[\da-f]+))?/giu;

/** Font files are split by alphabet: only the ones with a used letter matter. */
const covers = (range: string, text: string): boolean => {
  if (range === "") {
    return true;
  }
  const spans = [...range.matchAll(RANGE)].map(({ groups }) => ({
    from: Number.parseInt(groups?.from ?? "", 16),
    to: Number.parseInt(groups?.to ?? groups?.from ?? "", 16),
  }));
  return [...text.replaceAll(/\s/gu, "")].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return spans.some(({ from, to }) => code >= from && code <= to);
  });
};

const toDataUrl = (blob: Blob) =>
  // oxlint-disable-next-line promise/avoid-new -- FileReader has no promise API.
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(blob);
  });

const embed = ({ rule, base }: FontFace) =>
  Effect.gen(function* embedFace() {
    const { style } = rule;
    const source = /url\(["']?(?<url>[^"')]+)/u.exec(
      style.getPropertyValue("src")
    )?.groups?.url;
    if (!source) {
      return "";
    }
    const data = yield* attempt(async () => {
      const response = await fetch(new URL(source, base));
      if (!response.ok) {
        throw new Error(`Font ${response.status}`);
      }
      return toDataUrl(await response.blob());
    });
    const copied = [
      "font-family",
      "font-weight",
      "font-stretch",
      "unicode-range",
    ]
      .map((name) => [name, style.getPropertyValue(name)])
      .filter(([, value]) => value)
      .map(([name, value]) => `${name}:${value};`)
      .join("");
    return `@font-face{${copied}src:url(${data}) format("woff2");}`;
  });

/** Without its fonts the file still works, in the reader's own ones. */
const fontStyles = (text: string) =>
  Effect.all(
    [...document.styleSheets]
      .flatMap((sheet) =>
        facesIn(rulesOf(sheet), sheet.href ?? document.baseURI)
      )
      .filter(
        ({ rule: { style } }) =>
          FAMILIES.some((family) =>
            style.getPropertyValue("font-family").includes(family)
          ) && covers(style.getPropertyValue("unicode-range"), text)
      )
      .map((face) => embed(face).pipe(Effect.catch(() => Effect.succeed("")))),
    { concurrency: "unbounded" }
  ).pipe(Effect.map((faces) => faces.join("")));

const standaloneSvg = (svg: SVGSVGElement) =>
  Effect.gen(function* standalone() {
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute("width", String(SHEET.width));
    copy.setAttribute("height", String(SHEET.height));
    for (const element of [copy, ...copy.querySelectorAll("[class]")]) {
      element.removeAttribute("class");
    }
    const style = document.createElementNS(copy.namespaceURI, "style");
    style.textContent = yield* fontStyles(svg.textContent ?? "");
    copy.prepend(style);
    return new XMLSerializer().serializeToString(copy);
  });

/** Ink at a third of its strength, as if the table showed through. */
const HOLE_SHADE = "rgb(18 41 85 / 32%)";
const FONT_WAIT_MS = 120;

const pause = (ms: number) => Effect.runPromise(Effect.sleep(ms));

const drawPng = async (svg: string): Promise<Blob> => {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = SHEET.width * PNG_SCALE;
    canvas.height = SHEET.height * PNG_SCALE;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("No 2D canvas");
    }
    // Browsers load the fonts inside a picture only when it is first drawn, so
    // that drawing can lack text. The early passes ask for them, the last stays.
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    await pause(FONT_WAIT_MS);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    await pause(FONT_WAIT_MS);
    // Chats and feeds put any color behind a transparent picture, so the holes
    // get a shade of the paper instead.
    context.fillStyle = PAPER;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = HOLE_SHADE;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    // oxlint-disable-next-line promise/avoid-new -- toBlob has no promise API.
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) =>
        blob ? resolve(blob) : reject(new Error("The canvas gave no image"))
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
};

export const engravingFile = (
  svg: SVGSVGElement,
  format: ExportFormat
): Effect.Effect<Blob, ExportError> =>
  Effect.gen(function* file() {
    const text = yield* standaloneSvg(svg);
    return format === "svg"
      ? new Blob([text], { type: "image/svg+xml" })
      : yield* attempt(() => drawPng(text));
  });

export const saveFile = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Not right away: some browsers read the address after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
