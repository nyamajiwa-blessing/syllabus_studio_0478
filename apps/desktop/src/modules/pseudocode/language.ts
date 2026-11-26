import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { KEYWORDS, LIBRARY_ROUTINES, normaliseSource } from '@ss/pseudocode-engine';

const TYPE_WORDS = new Set(['INTEGER', 'REAL', 'CHAR', 'STRING', 'BOOLEAN', 'ARRAY', 'OF']);
const OPERATOR_WORDS = new Set(['AND', 'OR', 'NOT', 'DIV', 'MOD']);

/** Syntax highlighting for 0478 pseudocode. Token names are @lezer/highlight tag names. */
export const pseudocodeLanguage = StreamLanguage.define<null>({
  name: 'pseudocode-0478',
  startState: () => null,
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match('//')) {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match(/^"[^"]*"?/) || stream.match(/^'[^']*'?/)) return 'string';
    if (stream.match(/^\d+(\.\d+)?/)) return 'number';
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (word === 'TRUE' || word === 'FALSE') return 'atom';
      if (TYPE_WORDS.has(word)) return 'typeName';
      if (OPERATOR_WORDS.has(word)) return 'operatorKeyword';
      if (KEYWORDS.has(word)) return 'keyword';
      if (LIBRARY_ROUTINES.has(word)) return 'labelName';
      return 'variableName';
    }
    if (stream.match(/^(←|<-|<=|>=|<>|[=<>+\-*/^])/)) return 'operator';
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: '//' } },
});

/** Colours come from CSS variables, so they follow the Light / Dark / Projector theme. */
export const pseudocodeHighlighting = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--code-keyword)', fontWeight: '700' },
    { tag: tags.typeName, color: 'var(--code-type)', fontWeight: '700' },
    { tag: tags.string, color: 'var(--code-string)' },
    { tag: [tags.number, tags.atom], color: 'var(--code-number)' },
    { tag: tags.comment, color: 'var(--code-comment)', fontStyle: 'italic' },
    { tag: tags.labelName, color: 'var(--code-builtin)' },
    { tag: tags.operator, color: 'var(--code-operator)' },
  ]),
);

/** Typing < then - gives ←, as the exam writes assignment. */
export const arrowOnType = EditorView.inputHandler.of((view, from, to, text) => {
  if (text !== '-' || from === 0 || view.state.sliceDoc(from - 1, from) !== '<') return false;
  view.dispatch({ changes: { from: from - 1, to, insert: '←' }, selection: { anchor: from }, userEvent: 'input.type' });
  return true;
});

/** Pasted code from Word or a PDF: straight quotes, ← for <-, \n line endings. */
export const normaliseOnPaste = EditorView.domEventHandlers({
  paste(event, view) {
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return false;
    const clean = normaliseSource(text).replace(/<-/g, '←');
    if (clean === text) return false;
    event.preventDefault();
    view.dispatch(view.state.replaceSelection(clean));
    return true;
  },
});
