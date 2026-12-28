import { MAX_IMAGES, MAX_IMAGE_BYTES } from "../shared/annotations";
import type { AnnotationStore } from "./store";

type ImageRef = { path: string };
type DraftItem = { url?: string; saved?: ImageRef };
interface PasteEvent {
  clipboardData?: { files: ArrayLike<Blob> };
  preventDefault(): void;
  stopPropagation(): void;
}

export class ImageDraft {
  items: DraftItem[];
  error = "";
  saving = false;
  private pending?: (images: ImageRef[]) => void;
  constructor(private store: AnnotationStore, private render: () => void, images: ImageRef[] = []) {
    this.items = images.map(saved => ({ saved, url: store.preview(saved) }));
  }

  paste = (event: PasteEvent) => {
    const files = Array.from(event.clipboardData?.files ?? []).filter(f => f.type.startsWith("image/"));
    if (!files.length) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.saving) return;
    this.error = "";
    for (const file of files) {
      if (this.items.length >= MAX_IMAGES || file.size > MAX_IMAGE_BYTES ||
          !/^image\/(png|jpeg|webp)$/.test(file.type)) {
        this.error = "Up to 4 PNG, JPEG or WebP images, 8 MB each.";
        break;
      }
      const item: DraftItem = {};
      this.items.push(item);
      const reader = new FileReader();
      reader.onload = () => {
        item.url = String(reader.result);
        this.render();
        if (this.pending) this.save(this.pending);
      };
      reader.onerror = () => {
        this.remove(item);
        this.error = "Could not read image. Paste again.";
        this.render();
      };
      reader.readAsDataURL(file);
    }
    this.render();
  };

  remove(item: DraftItem) {
    if (this.saving) return;
    this.pending = undefined;
    this.items = this.items.filter(i => i !== item);
    this.error = "";
    this.render();
  }

  save(done: (images: ImageRef[]) => void) {
    if (this.saving) return;
    if (this.items.some(item => !item.url && !item.saved)) {
      this.pending = done;
      return;
    }
    this.pending = undefined;
    if (this.items.every(item => item.saved)) {
      done(this.items.map(item => item.saved!));
      return;
    }
    this.saving = true;
    this.error = "";
    this.render();
    void this.upload().then(() => {
      this.saving = false;
      done(this.items.map(item => item.saved!));
    }, () => {
      this.saving = false;
      this.error = "Image upload failed. Save again or remove the image.";
      this.render();
    });
  }

  private async upload() {
    for (const item of this.items) {
      item.saved ??= await this.store.uploadImage(item.url!);
    }
  }
}
