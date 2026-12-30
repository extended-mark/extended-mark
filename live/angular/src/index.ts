// @extended-mark/angular-live: <xtmd-live-doc [source]="text" />, an Extended Mark document compiled in the browser by
// @extended-mark/wasm as it is edited, and drawn by @extended-mark/angular's <xtmd-doc>. A text that compiles replaces
// the page, keeping `$state` where its fields still exist; one that doesn't leaves the last page
// that did, and its errors come out of (error) ({ kind: "compile", diagnostics }). The
// renderer, @extended-mark/angular, ships no WebAssembly; this one does.

import { ChangeDetectorRef, Component, EventEmitter, Input, Output, ViewChild, inject, type OnChanges, type OnDestroy, type Type } from "@angular/core";
import { XtmdDoc } from "@extended-mark/angular";
import { Live, type Builds, type PackFile, type WasmSource } from "@extended-mark/live";
import type { Call, Input as Given, ir } from "@extended-mark/runtime";
import type { DocError, Restored, Snapshot } from "@extended-mark/widgets";
import type { DocProps } from "@extended-mark/widgets/doc";

@Component({
  selector: "xtmd-live-doc",
  standalone: true,
  imports: [XtmdDoc],
  host: { style: "display: contents" },
  template: `<xtmd-doc [ir]="ir" [state]="state" [defaultState]="defaultState" [defaultSnapshot]="defaultSnapshot" [page]="page" [externs]="externs" [fns]="fns" [widgets]="widgets" [components]="components" [measure]="measure" (stateChange)="stateChange.emit($event)" (error)="error.emit($event)" (calls)="calls.emit($event)" />`,
})
export class XtmdLiveDoc implements OnChanges, OnDestroy {
  /** The document's text. */
  @Input({ required: true }) source!: string;
  /** Its path, for diagnostics: `page.xtmd` when left out. */
  @Input() path?: string;
  /** The files of the packs it uses. */
  @Input() packs?: PackFile[];
  /** Where xtmd.wasm is, when `compiler` isn't given. */
  @Input() wasm?: WasmSource;
  /** A compiler in hand: given one already loaded, the first render has the page, on a server too. */
  @Input() compiler?: Builds;
  /** The text is still arriving: the page follows it to its last word, until this is false. */
  @Input() streaming?: boolean;
  @Input() state?: DocProps["state"];
  @Input() defaultState?: DocProps["defaultState"];
  @Input() defaultSnapshot?: DocProps["defaultSnapshot"];
  @Input() page?: DocProps["page"];
  @Input() externs?: DocProps["externs"];
  @Input() fns?: DocProps["fns"];
  @Input() widgets?: DocProps["widgets"];
  @Input() components?: Record<string, Type<unknown>>;
  @Input() measure?: DocProps["measure"];

  @Output() readonly stateChange = new EventEmitter<Record<string, Given>>();
  /** A text that didn't compile, as well as everything <xtmd-doc>'s (error) says. */
  @Output() readonly error = new EventEmitter<DocError>();
  @Output() readonly calls = new EventEmitter<Call[]>();

  /** The IR drawn: the last text that compiled. */
  ir: DocProps["ir"];
  @ViewChild(XtmdDoc) private inner?: XtmdDoc;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly live = new Live(() => {
    this.ir = this.live.ir;
    this.cdr.markForCheck();
  });

  ngOnChanges(): void {
    this.live.update({ source: this.source, path: this.path, packs: this.packs, wasm: this.wasm, compiler: this.compiler, streaming: this.streaming }, (e) => this.error.emit(e));
    this.ir = this.live.ir;
  }

  ngOnDestroy(): void {
    this.live.destroy();
  }

  // ---- the handle: <xtmd-doc>'s

  get document() {
    return this.inner?.document;
  }
  set(changes: Record<string, Given>): void {
    this.inner?.set(changes);
  }
  getState(): Record<string, Given> {
    return this.inner?.getState() ?? {};
  }
  markdown(): string {
    return this.inner?.markdown() ?? "";
  }
  expose(channel: string, name: string, ...args: Given[]): void {
    this.inner?.expose(channel, name, ...args);
  }
  snapshot(): Snapshot {
    return this.inner!.snapshot();
  }
  restore(snap: Snapshot): Restored {
    return this.inner!.restore(snap);
  }
}

export { Compiler, compiler, type Builds, type LiveProps, type PackFile, type WasmSource } from "@extended-mark/live";
