// Shows the Markdown of a text. Everything becomes an element that is made here, so
// nothing that somebody wrote can run on the page.
import { Marked, type Token, type Tokens } from "marked";
import { make } from "../src/dom";

/** Underlined words, as the editor of Eä writes them. */
const underline = {
  name: "underline",
  level: "inline" as const,
  start: (text: string) => text.indexOf("++"),
  tokenizer(this: { lexer: { inlineTokens: (text: string) => Token[] } }, text: string) {
    const found = /^\+\+(?=\S)([\s\S]*?\S)\+\+/.exec(text);
    if (found) return { type: "underline", raw: found[0], tokens: this.lexer.inlineTokens(found[1]) };
  },
};
const marked = new Marked({ gfm: true, extensions: [underline] });
const RECORD = "record:";
const BREAK = /^<br\s*\/?>$/i;

type Around = { knows: (record: string) => boolean; paint: (link: HTMLElement, record: string) => void };

const PLAIN: { [type: string]: keyof HTMLElementTagNameMap } = {
  paragraph: "p", strong: "strong", em: "em", del: "s", underline: "u", blockquote: "blockquote", list_item: "li", text: "span",
};

function shown(tokens: Token[], around: Around): Node[] {
  return tokens.flatMap((token): Node[] => {
    const inside = () => shown(token.type === "table" ? [] : ((token as Tokens.Generic).tokens ?? []), around);
    const element = (tag: keyof HTMLElementTagNameMap, children = inside()) => {
      const it = make(tag);
      it.append(...children);
      return [it];
    };
    switch (token.type) {
      case "space":
      case "def":
        return [];
      case "br":
        return [make("br")];
      case "hr":
        return [make("hr")];
      case "heading":
        // The title of the text itself stands above these.
        return element((["h3", "h4", "h5", "h6"] as const)[Math.min(3, token.depth - 1)]);
      case "list": {
        const list = make(token.ordered ? "ol" : "ul");
        if (token.ordered && token.start !== 1) list.setAttribute("start", String(token.start));
        list.append(...shown(token.items, around));
        return [list];
      }
      case "code":
      case "codespan":
        return [make("code", token.text)];
      case "table": {
        const table = make("table");
        const row = (cells: Tokens.TableCell[], tag: "th" | "td") => {
          const line = make("tr");
          for (const cell of cells) line.append(element(tag, shown(cell.tokens, around))[0]);
          return line;
        };
        table.append(row(token.header, "th"), ...token.rows.map((r: Tokens.TableCell[]) => row(r, "td")));
        return [table];
      }
      case "link": {
        const { href } = token as Tokens.Link;
        if (href.startsWith(RECORD)) {
          const record = href.slice(RECORD.length);
          if (!around.knows(record)) return inside();
          const [link] = element("a");
          link.className = "link";
          link.tabIndex = 0;
          link.setAttribute("role", "link");
          link.dataset.open = record;
          around.paint(link, record);
          return [link];
        }
        if (!/^https?:/i.test(href)) return inside();
        const [link] = element("a") as [HTMLAnchorElement];
        Object.assign(link, { href, target: "_blank", rel: "noopener noreferrer", className: "out" });
        return [link];
      }
      case "image":
        // Another computer would learn who reads it.
        return [document.createTextNode(token.text)];
      case "text":
      case "escape":
        return token.type === "text" && token.tokens ? inside() : [document.createTextNode(unescaped(token.text))];
      case "html":
        // The only way to begin a new line in a cell.
        if (BREAK.test(token.raw)) return [make("br")];
        return [document.createTextNode(token.raw)];
      default:
        return PLAIN[token.type] ? element(PLAIN[token.type]) : [document.createTextNode(token.raw)];
    }
  });
}

const reader = new DOMParser();
/** Signs such as & are written in another way in Markdown. */
const unescaped = (text: string) => (text.includes("&") ? (reader.parseFromString(text.replaceAll("<", "&lt;"), "text/html").body.textContent ?? text) : text);

export const written = (text: string, around: Around) => shown(marked.lexer(text), around);

/** Only the words, for the search. */
export function wordsOf(text: string): string {
  const words = (tokens: Token[]): string =>
    tokens
      .map((t) => {
        if (t.type === "list") return t.items.map((i: Token) => words([i])).join(" ");
        if (t.type === "table") return [t.header, ...t.rows].flat().map((c: Tokens.TableCell) => words(c.tokens)).join(" ");
        const { tokens: inside, text = "" } = t as Tokens.Generic;
        const own = inside ? words(inside) : t.type === "space" || t.type === "br" || (t.type === "html" && BREAK.test(t.raw)) ? " " : unescaped(text);
        return ["paragraph", "heading", "list_item", "blockquote"].includes(t.type) ? `${own} ` : own;
      })
      .join("");
  return words(marked.lexer(text)).replace(/\s+/g, " ").trim();
}
/** The records that a text leads to. */
export const linksIn = (text: string) => [...text.matchAll(/\]\(record:([0-9a-f]+)\)/g)].map((m) => m[1]);
