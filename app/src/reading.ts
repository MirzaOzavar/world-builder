// A page for reading only: in the player view, and beside a session.
import type { Calendar, Named, Page } from "./backend";
import { button, make } from "./dom";
import { detailsLine, detailsText } from "./details";
import { ReadOnlyText } from "./editor";
import { whenText } from "./dates";
import { asText } from "./fields";
import { lookOf, paint } from "./look";
import { readOnlyGallery } from "./pictures";
import { leads } from "./preview";
import { recordOf } from "./record-links";
import { texts } from "./texts";

/** What there is around the page. Links lead only to these records. */
type Around = { records: Named[]; calendar: Calendar };

export class Reading {
  private shown: ReadOnlyText[] = [];

  /** The page without its name. The texts live until `close`. */
  show(page: Page, all: Around, open: (id: string) => void): HTMLElement[] {
    const known = new Set(all.records.map((r) => r.id));
    const written = (text: string) => {
      const shown = new ReadOnlyText(withoutLinksTo(text, (id) => !known.has(id)), open);
      this.shown.push(shown);
      return shown.element;
    };
    const links = (links: Page["links"], labels: boolean) => {
      const line = make("div", "", "links");
      for (const link of links) {
        const chip = paint(make("span", "", "chip"), lookOf(link.record));
        if (labels) chip.append(make("small", link.label));
        chip.append(leads(link.record, button(link.name, () => open(link.record))));
        const said = detailsText(link.details, all.calendar);
        if (said) chip.append(make("small", said));
        line.append(chip);
      }
      return line;
    };
    const filled = page.fields.filter((f) => f.links.length || f.values.some((v) => asText(v.content, all)));
    const fields = filled.map((field) => {
      const row = make("div", "", "field");
      row.append(make("h2", field.name));
      if (field.links.length) row.append(links(field.links, false));
      for (const value of field.values) {
        const { content } = value;
        row.append(content.type === "text" ? written(content.value) : make("span", asText(content, all)));
        row.append(...detailsLine(value, all));
      }
      return row;
    });
    const sections = page.sections
      .filter((s) => asText(s.content, all))
      .map((one) => {
        const { title, content } = one;
        const section = make("article");
        const inside = content.type === "text" ? written(content.value) : make("p", asText(content, all));
        section.append(make("h2", title), ...detailsLine(one, all), inside);
        return section;
      });
    const rest = page.links.length ? [make("div", "", "field")] : [];
    rest[0]?.append(make("h2", texts.links), links(page.links, true));
    const when = page.event && whenText(page.event.when, all.calendar);
    const truth = page.event && detailsText(page.event.details, all.calendar);
    const dated = when ? [make("p", [when, truth].filter(Boolean).join(", "), "when-text")] : [];
    const names = page.names.map(({ name, details }) => {
      const said = detailsText(details, all.calendar);
      return said ? `${name} (${said})` : name;
    });
    const also = names.length ? [make("p", `${texts.alsoCalled}: ${names.join("; ")}`, "when-text")] : [];
    const facts = fields.length ? [make("div", "", "facts")] : [];
    facts[0]?.append(...fields);
    return [...also, ...dated, ...readOnlyGallery(page.pictures), ...facts, ...sections, ...rest];
  }

  close() {
    this.shown.forEach((text) => text.close());
    this.shown = [];
  }
}

/** Not even that a page exists is told, so its link becomes plain text. */
const withoutLinksTo = (text: string, hidden: (id: string) => boolean) =>
  text.replace(/\[((?:\\.|[^\]\\])*)\]\((record:[^)]*)\)/g, (link, name, to) => (hidden(recordOf(to)!) ? name : link));
