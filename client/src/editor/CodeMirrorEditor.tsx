import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { latex } from 'codemirror-lang-latex';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

// Editor chrome keyed to the Editorial Engineering tokens. The surface uses a
// dedicated --editor-bg so it can be lifted (lighter) in dark mode for readability.
const editorTheme = EditorView.theme({
  '&': { backgroundColor: 'var(--editor-bg)', color: 'var(--ink)', height: '100%', fontSize: '13px' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
  '.cm-content': { caretColor: 'var(--accent)', paddingBlock: '8px' },
  '.cm-gutters': { backgroundColor: 'var(--editor-bg)', color: 'var(--ink-soft)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in oklch, var(--accent) 9%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--ink)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--accent-soft)',
  },
  '.cm-cursor': { borderLeftColor: 'var(--accent)' },
  '&.cm-focused': { outline: 'none' },
});

// Token colours via CSS variables so the same highlight reads well in light AND
// dark mode (the variables flip per theme). Replaces CodeMirror's light-only default.
const resutexHighlight = HighlightStyle.define([
  {
    tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.macroName],
    color: 'var(--tok-command)',
  },
  { tag: [t.tagName, t.typeName, t.className, t.labelName], color: 'var(--tok-command)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--tok-comment)', fontStyle: 'italic' },
  { tag: [t.string, t.special(t.string), t.character, t.regexp], color: 'var(--tok-string)' },
  { tag: [t.number, t.integer, t.float, t.bool, t.atom], color: 'var(--tok-number)' },
  {
    tag: [t.bracket, t.squareBracket, t.brace, t.paren, t.punctuation, t.separator, t.operator],
    color: 'var(--tok-bracket)',
  },
  { tag: [t.variableName, t.propertyName, t.attributeName, t.content], color: 'var(--ink)' },
]);

interface Props {
  value: string;
  onChange: (value: string) => void;
}

export function CodeMirrorEditor({ value, onChange }: Props) {
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      height="100%"
      theme={editorTheme}
      extensions={[latex(), syntaxHighlighting(resutexHighlight)]}
      basicSetup={{
        lineNumbers: true,
        foldGutter: true,
        highlightActiveLine: true,
        highlightActiveLineGutter: true,
        bracketMatching: true,
        closeBrackets: true,
        autocompletion: true,
        syntaxHighlighting: false,
      }}
      style={{ height: '100%', overflow: 'hidden' }}
    />
  );
}
