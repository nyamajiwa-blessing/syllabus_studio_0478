import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { indentUnit } from '@codemirror/language';
import { linter, lintGutter, setDiagnostics, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { Compartment, EditorState, RangeSet, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration,
  drawSelection,
  EditorView,
  gutter,
  GutterMarker,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import type { Diagnostic } from '@ss/pseudocode-engine';
import { useEffect, useImperativeHandle, useRef, type RefObject } from 'react';
import { arrowOnType, normaliseOnPaste, pseudocodeHighlighting, pseudocodeLanguage } from './language';

export interface EditorHandle {
  focusLine(line: number): void;
}

interface Props {
  value: string;
  onChange(value: string): void;
  readOnly: boolean;
  diagnostics: readonly Diagnostic[];
  /** Line to highlight: the statement about to run, or where an error happened. */
  currentLine: number | null;
  currentLineKind: 'paused' | 'error';
  breakpoints: ReadonlySet<number>;
  onToggleBreakpoint(line: number): void;
  handle?: RefObject<EditorHandle | null>;
}

// ---- current-line highlight ----------------------------------------------------

const setCurrentLine = StateEffect.define<{ line: number | null; kind: 'paused' | 'error' }>();

const currentLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects) {
      if (!e.is(setCurrentLine)) continue;
      const { line, kind } = e.value;
      if (line === null || line < 1 || line > tr.state.doc.lines) return Decoration.none;
      const from = tr.state.doc.line(line).from;
      return Decoration.set([Decoration.line({ class: kind === 'error' ? 'cm-run-error' : 'cm-run-current' }).range(from)]);
    }
    return tr.docChanged ? Decoration.none : deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

// ---- breakpoints -----------------------------------------------------------------

const setBreakpoints = StateEffect.define<readonly number[]>();

class BreakpointMarker extends GutterMarker {
  override toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-breakpoint-dot';
    dot.setAttribute('aria-label', 'Breakpoint');
    return dot;
  }
}
const breakpointMarker = new BreakpointMarker();

const breakpointField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    for (const e of tr.effects) {
      if (!e.is(setBreakpoints)) continue;
      const doc = tr.state.doc;
      return RangeSet.of(
        e.value.filter((l) => l >= 1 && l <= doc.lines).map((l) => breakpointMarker.range(doc.line(l).from)),
        true,
      );
    }
    return set.map(tr.changes);
  },
});

function breakpointGutter(onToggle: (line: number) => void): Extension {
  return [
    breakpointField,
    gutter({
      class: 'cm-breakpoint-gutter',
      markers: (view) => view.state.field(breakpointField),
      initialSpacer: () => breakpointMarker,
      domEventHandlers: {
        mousedown(view, block) {
          onToggle(view.state.doc.lineAt(block.from).number);
          return true;
        },
      },
    }),
  ];
}

// ---- component -------------------------------------------------------------------

export function PseudocodeEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const readOnly = useRef(new Compartment());
  // Latest callbacks, so the editor (created once) always calls the current ones.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          breakpointGutter((line) => latest.current.onToggleBreakpoint(line)),
          lineNumbers(),
          lintGutter(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          drawSelection(),
          history(),
          indentUnit.of('    '),
          EditorState.tabSize.of(4),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          pseudocodeLanguage,
          pseudocodeHighlighting,
          arrowOnType,
          normaliseOnPaste,
          linter(null),
          currentLineField,
          readOnly.current.of(EditorState.readOnly.of(false)),
          EditorView.contentAttributes.of({ 'aria-label': 'Pseudocode editor', spellcheck: 'false', tabindex: '0' }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) latest.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
  }, []);

  // Replace the document when the value changes from outside (e.g. loading an example).
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== props.value) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: props.value } });
    }
  }, [props.value]);

  useEffect(() => {
    view.current?.dispatch({ effects: readOnly.current.reconfigure(EditorState.readOnly.of(props.readOnly)) });
  }, [props.readOnly]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const doc = v.state.doc;
    const diagnostics: CmDiagnostic[] = props.diagnostics
      .filter((d) => d.line >= 1 && d.line <= doc.lines)
      .map((d) => {
        const line = doc.line(d.line);
        const from = d.col ? Math.min(line.from + d.col - 1, line.to) : line.from;
        const to = d.endCol ? Math.min(line.from + d.endCol - 1, line.to) : line.to;
        return { from, to: Math.max(to, from), severity: d.severity, message: d.message };
      });
    v.dispatch(setDiagnostics(v.state, diagnostics));
  }, [props.diagnostics]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch({ effects: setCurrentLine.of({ line: props.currentLine, kind: props.currentLineKind }) });
    if (props.currentLine && props.currentLine <= v.state.doc.lines) {
      v.dispatch({ effects: EditorView.scrollIntoView(v.state.doc.line(props.currentLine).from, { y: 'nearest' }) });
    }
  }, [props.currentLine, props.currentLineKind]);

  useEffect(() => {
    view.current?.dispatch({ effects: setBreakpoints.of([...props.breakpoints]) });
  }, [props.breakpoints]);

  useImperativeHandle(
    props.handle,
    () => ({
      focusLine(line: number) {
        const v = view.current;
        if (!v || line < 1 || line > v.state.doc.lines) return;
        const pos = v.state.doc.line(line).from;
        v.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
        v.focus();
      },
    }),
    [],
  );

  return <div ref={host} className="pseudocode-editor h-full min-h-0 overflow-hidden rounded-lg border border-line" />;
}
