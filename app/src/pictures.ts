// The pictures of a page.
import { backend, imageUrl, type Page, type Picture } from "./backend";
import { $, ask, askName, bin, button, labelled, make, withIcon } from "./dom";
import type { FieldsOptions } from "./fields";
import { eye } from "./marks";
import { texts } from "./texts";
import { deleteWithUndo } from "./undo";

/** A small picture that opens large. */
function small(picture: Picture): HTMLElement {
  const image = make("img");
  image.src = imageUrl(picture.image);
  image.alt = picture.caption || texts.picture;
  // Large files do not hold up the text of the page.
  image.loading = "lazy";
  image.decoding = "async";
  const open = button("", () => enlarge(picture));
  open.append(image);
  return open;
}

/** Covers everything, also in the player view. A click or Escape closes it. */
export function enlarge(picture: Pick<Picture, "image" | "caption">) {
  const dialog = $<HTMLDialogElement>("picture");
  const image = make("img");
  image.src = imageUrl(picture.image);
  image.alt = picture.caption || texts.picture;
  const close = button(texts.close, () => dialog.close());
  dialog.replaceChildren(image, ...(picture.caption ? [make("p", picture.caption)] : []), close);
  dialog.onclick = () => dialog.close();
  dialog.onclose = () => dialog.replaceChildren();
  dialog.showModal();
}

const figure = (picture: Picture, ...more: HTMLElement[]) => {
  const element = make("figure");
  const line = make("figcaption");
  line.append(make("span", picture.caption), ...more);
  element.append(small(picture), line);
  return element;
};

const row = (figures: HTMLElement[]) => {
  const element = make("div", "", "pictures");
  element.append(...figures);
  return figures.length ? [element] : [];
};

/** The first picture of a page that is only read. */
export const readOnlyBanner = (picture: Picture) => {
  const element = figure(picture);
  element.classList.add("banner");
  return element;
};

export const readOnlyGallery = (pictures: Picture[]) => row(pictures.map((p) => figure(p)));

/** The first picture stands large above the name, the others in a row. */
export function gallery(page: Page, options: FieldsOptions): { banner: HTMLElement[]; rest: HTMLElement[] } {
  const [first, ...rest] = page.pictures.map((picture, place) => {
      const name = picture.caption || texts.picture;
      const change = button(texts.edit, () => editPicture(picture, place === 0, options));
      change.setAttribute("aria-label", `${texts.edit}: ${name}`);
      const open = eye(name, picture.open, (to) => options.change(() => backend.setOpen(picture.id, to)));
      return figure(picture, open, change, bin(texts.deleteThis(name), () => deletePicture(picture, options)));
    });
  first?.classList.add("banner");
  return { banner: first ? [first] : [], rest: row(rest) };
}

const deletePicture = ({ id, caption }: Picture, options: FieldsOptions) =>
  deleteWithUndo(id, texts.isDeleted(caption || texts.picture), () => backend.deletePart(id), options.change);

function editPicture(picture: Picture, first: boolean, options: FieldsOptions) {
  const { id, caption } = picture;
  const dialog = $<HTMLDialogElement>("ask");
  const then = (work: () => Promise<unknown>) => () => {
    dialog.close();
    options.change(work);
  };
  const front = button(texts.moveEarlier, then(() => backend.movePart(id, null)));
  front.disabled = first;
  const buttons = make("div", "", "buttons");
  buttons.append(
    button(texts.caption, () =>
      askName(texts.caption, texts.save, caption, (to) => options.change(() => backend.setCaption(id, to))),
    ),
    front,
    button(texts.delete, () => {
      dialog.close();
      deletePicture(picture, options);
    }),
    button(texts.cancel, () => dialog.close()),
  );
  ask(caption || texts.picture, texts.editPictureText, [buttons]);
}

export function addPictureButton(page: Page, options: FieldsOptions): HTMLElement {
  const add = withIcon(button("", () => askPictures(page, options)), "picture", texts.addPicture);
  add.id = "add-picture";
  return add;
}

function askPictures(page: Page, options: FieldsOptions) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form");
  const file = make("input");
  file.type = "file";
  file.accept = "image/png,image/jpeg,image/webp";
  file.multiple = true;
  file.setAttribute("aria-label", texts.addPicture);
  const caption = make("input");
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.add, "main"), button(texts.cancel, () => dialog.close()));
  form.append(file, labelled(texts.caption, caption), buttons);
  form.onsubmit = (event) => {
    event.preventDefault();
    const chosen = [...(file.files ?? [])];
    if (!chosen.length) return;
    dialog.close();
    options.change(async () => {
      for (const image of chosen) {
        await backend.addPicture(page.id, caption.value.trim(), await image.arrayBuffer());
      }
    });
  };
  ask(texts.addPicture, texts.addPictureText, [form]);
}
