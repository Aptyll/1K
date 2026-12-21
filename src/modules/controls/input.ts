import type { ActionId, CameraInput, SettingsStore } from '@contracts';
import type { Bindings } from './bindings';
import { isModifier, keyName, keyOf, partsOf } from './keys';

/** How close to the window's edge the pointer scrolls the view, in pixels. */
const EDGE = 8;
/** Moving less than this is a click and not a drag. */
const DRAG_START = 5;

export interface InputEvents {
  /** Contexts whose keys work now, the most specific first. */
  contexts(): readonly string[];
  action(id: ActionId): void;
  /** Escape, which cannot be rebound. */
  cancel(): void;
  leftClick(x: number, y: number, event: PointerEvent): void;
  box(box: { left: number; top: number; right: number; bottom: number }, event: PointerEvent): void;
  rightClick(x: number, y: number, event: PointerEvent): void;
  /** True if a left press may become a selection box. */
  canDrag(): boolean;
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement
    ? !['range', 'checkbox', 'radio', 'button'].includes(target.type)
    : target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);

/** Reads the mouse and keyboard, and says what the player meant by them. */
export class Input {
  readonly pointer = { x: innerWidth / 2, y: innerHeight / 2 };
  /** The selection box being drawn. */
  box: { left: number; top: number; right: number; bottom: number } | null = null;
  suspended = 0;

  /** Physical key to the name it had when pressed, because Shift can change it. */
  private held = new Map<string, string>();
  private pressed: { x: number; y: number } | null = null;
  private dragging = false;
  private inWindow = false;
  private drag = { x: 0, y: 0 };
  private zoomSteps = 0;
  private capture: ((key: string | null) => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly bindings: Bindings,
    private readonly settings: SettingsStore,
    private readonly events: InputEvents,
  ) {
    canvas.style.outline = 'none';
    addEventListener('keydown', (event) => this.keyDown(event));
    addEventListener('keyup', (event) => this.keyUp(event));
    addEventListener('blur', () => this.release());
    addEventListener('contextmenu', (event) => event.preventDefault());
    addEventListener('pointermove', (event) => this.pointerMove(event));
    document.documentElement.addEventListener('pointerleave', () => (this.inWindow = false));
    canvas.addEventListener('pointerdown', (event) => this.pointerDown(event));
    canvas.addEventListener('pointerup', (event) => this.pointerUp(event));
    canvas.addEventListener('pointercancel', () => this.release());
    canvas.addEventListener('wheel', (event) => this.wheel(event), { passive: false });
  }

  release(): void {
    this.held.clear();
    this.pressed = null;
    this.box = null;
    this.dragging = false;
    this.inWindow = false;
  }

  captureKey(done: (key: string | null) => void): () => void {
    this.capture = done;
    return () => {
      if (this.capture === done) this.capture = null;
    };
  }

  isHeld(id: ActionId): boolean {
    if (this.suspended) return false;
    const names = new Set(this.held.values());
    const contexts = this.events.contexts();
    return this.bindings.keysOf(id).some(
      // A key can mean something else right now, such as Delete while a building is selected.
      (key) => partsOf(key).every((part) => names.has(part)) && this.bindings.find(key, contexts) === id,
    );
  }

  private keyDown(event: KeyboardEvent): void {
    if (this.capture) {
      event.preventDefault();
      if (event.code === 'Escape') this.finishCapture(null);
      else if (!event.repeat && !isModifier(keyName(event)) && keyOf(event)) this.finishCapture(keyOf(event));
      return;
    }
    if (isTyping(event.target)) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) this.events.cancel();
      return;
    }
    const name = keyName(event);
    const id = this.bindings.find(keyOf(event), this.events.contexts());
    if (this.suspended && id !== 'menu') return;
    if (name) this.held.set(event.code, name);
    if (!id) return;
    // Keeps the browser from reloading, searching or scrolling instead.
    event.preventDefault();
    if (!event.repeat) this.events.action(id);
  }

  private keyUp(event: KeyboardEvent): void {
    this.held.delete(event.code);
    // A modifier can be a key of its own. It counts once it is let go alone.
    if (this.capture && isModifier(keyName(event)) && !event.ctrlKey && !event.altKey && !event.shiftKey) {
      this.finishCapture(keyName(event));
    }
  }

  private finishCapture(key: string | null): void {
    const done = this.capture;
    this.capture = null;
    done?.(key);
  }

  private pointerMove(event: PointerEvent): void {
    this.inWindow = true;
    if (this.dragging) {
      this.drag.x += event.clientX - this.pointer.x;
      this.drag.y += event.clientY - this.pointer.y;
    }
    this.pointer.x = event.clientX;
    this.pointer.y = event.clientY;
    if (!this.pressed) return;
    const { x, y } = this.pressed;
    if (!this.box && Math.hypot(event.clientX - x, event.clientY - y) < DRAG_START) return;
    this.box = {
      left: Math.min(x, event.clientX), right: Math.max(x, event.clientX),
      top: Math.min(y, event.clientY), bottom: Math.max(y, event.clientY),
    };
  }

  private pointerDown(event: PointerEvent): void {
    // Leaves text fields and menus, so that keys go to the game again.
    this.canvas.focus({ preventScroll: true });
    if (this.suspended) return;
    this.pointerMove(event);
    this.canvas.setPointerCapture(event.pointerId);
    if (event.button === 1) {
      event.preventDefault();
      this.dragging = true;
    } else if (event.button === 2) {
      this.events.rightClick(event.clientX, event.clientY, event);
    } else if (event.button === 0) {
      if (this.events.canDrag()) this.pressed = { x: event.clientX, y: event.clientY };
      else this.events.leftClick(event.clientX, event.clientY, event);
    }
  }

  private pointerUp(event: PointerEvent): void {
    if (event.button === 1) this.dragging = false;
    if (event.button !== 0 || !this.pressed) return;
    const { box } = this;
    this.pressed = null;
    this.box = null;
    if (box) this.events.box(box, event);
    else this.events.leftClick(event.clientX, event.clientY, event);
  }

  private wheel(event: WheelEvent): void {
    event.preventDefault();
    if (this.suspended) return;
    // One notch is about 100 pixels, or 3 lines in some browsers.
    const steps = event.deltaY / (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 100 : 3);
    this.zoom(Math.max(-3, Math.min(3, steps)));
  }

  zoom(steps: number): void {
    this.zoomSteps += steps;
  }

  takeCameraInput(): Omit<CameraInput, 'reset' | 'lookAt'> {
    const { controls } = this.settings.current;
    const axis = (less: boolean, more: boolean): number => Number(more) - Number(less);
    let [scrollX, scrollZ] = [0, 0];
    if (!this.suspended) {
      scrollX = axis(this.isHeld('camera-left'), this.isHeld('camera-right')) * controls.keyScrollSpeed;
      scrollZ = axis(this.isHeld('camera-up'), this.isHeld('camera-down')) * controls.keyScrollSpeed;
      if (controls.edgeScroll && this.inWindow && !this.dragging) {
        const { x, y } = this.pointer;
        scrollX ||= axis(x < EDGE, x >= innerWidth - EDGE) * controls.edgeScrollSpeed;
        scrollZ ||= axis(y < EDGE, y >= innerHeight - EDGE) * controls.edgeScrollSpeed;
      }
    }
    const drag = controls.dragSpeed * (controls.invertDrag ? -1 : 1);
    const result = {
      scrollX,
      scrollZ,
      dragX: this.drag.x * drag,
      dragY: this.drag.y * drag,
      zoom: this.zoomSteps * controls.zoomSpeed,
      rotate: axis(this.isHeld('camera-rotate-left'), this.isHeld('camera-rotate-right')) as -1 | 0 | 1,
    };
    this.drag = { x: 0, y: 0 };
    this.zoomSteps = 0;
    return result;
  }
}
