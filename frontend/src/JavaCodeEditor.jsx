import React, { useEffect, useRef } from 'react';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { java } from '@codemirror/lang-java';
import {
  bracketMatching,
  foldGutter,
  indentUnit,
  foldKeymap
} from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  snippetCompletion
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { linter, lintGutter } from '@codemirror/lint';
import { oneDark } from '@codemirror/theme-one-dark';

const JAVA_SNIPPETS = [
  snippetCompletion('Map<${1:Integer}, ${2:Integer}> ${3:map} = new HashMap<>();', {
    label: 'HashMap',
    type: 'class',
    detail: 'java.util.HashMap'
  }),
  snippetCompletion('Set<${1:Integer}> ${2:set} = new HashSet<>();', {
    label: 'HashSet',
    type: 'class',
    detail: 'java.util.HashSet'
  }),
  snippetCompletion('List<${1:Integer}> ${2:list} = new ArrayList<>();', {
    label: 'ArrayList',
    type: 'class',
    detail: 'java.util.ArrayList'
  }),
  snippetCompletion('Deque<${1:Integer}> ${2:dq} = new ArrayDeque<>();', {
    label: 'ArrayDeque',
    type: 'class',
    detail: 'java.util.ArrayDeque'
  }),
  snippetCompletion('PriorityQueue<${1:Integer}> ${2:pq} = new PriorityQueue<>();', {
    label: 'PriorityQueue',
    type: 'class',
    detail: 'java.util.PriorityQueue'
  }),
  snippetCompletion('StringBuilder ${1:sb} = new StringBuilder();', {
    label: 'StringBuilder',
    type: 'class',
    detail: 'java.lang.StringBuilder'
  }),
  snippetCompletion('Arrays.sort(${1:arr});', {
    label: 'Arrays.sort',
    type: 'method',
    detail: 'java.util.Arrays'
  }),
  snippetCompletion('Collections.sort(${1:list});', {
    label: 'Collections.sort',
    type: 'method',
    detail: 'java.util.Collections'
  }),
  snippetCompletion('System.out.println(${1:});', {
    label: 'sout / System.out.println',
    type: 'method',
    detail: 'Print to stdout'
  }),
  snippetCompletion('Math.max(${1:a}, ${2:b})', {
    label: 'Math.max',
    type: 'method',
    detail: 'java.lang.Math'
  }),
  snippetCompletion('Math.min(${1:a}, ${2:b})', {
    label: 'Math.min',
    type: 'method',
    detail: 'java.lang.Math'
  }),
  { label: 'ListNode', type: 'class', detail: 'Singly-linked list node' },
  { label: 'TreeNode', type: 'class', detail: 'Binary tree node' }
];

function javaStdlibCompletions(context) {
  const word = context.matchBefore(/[\w.]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;
  return {
    from: word.from,
    options: JAVA_SNIPPETS,
    validFor: /^[\w.]*$/
  };
}

function parseErrorDiagnostics(doc, errorText) {
  if (!errorText) return [];
  const diags = [];
  const regex = /Solution\.java:(\d+)(?::\s*error:\s*([^\n]+))?/g;
  let match;
  while ((match = regex.exec(errorText)) !== null) {
    const lineNum = Math.max(1, Math.min(doc.lines, Number(match[1])));
    const line = doc.line(lineNum);
    const msg = match[2]?.trim() || errorText.split('\n')[0];
    diags.push({
      from: line.from,
      to: line.to,
      severity: 'error',
      message: msg
    });
  }
  return diags;
}

export default function JavaCodeEditor({
  value,
  onChange,
  onRun,
  onSubmit,
  errorText = '',
  fontSize = 13,
  tabSize = 4,
  wordWrap = false
}) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const callbacksRef = useRef({ onChange, onRun, onSubmit, errorText });
  callbacksRef.current = { onChange, onRun, onSubmit, errorText };

  const themeComp = useRef(new Compartment());
  const tabComp = useRef(new Compartment());
  const wrapComp = useRef(new Compartment());

  useEffect(() => {
    if (!hostRef.current) return;

    const runSubmitKeymap = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          callbacksRef.current.onRun?.();
          return true;
        }
      },
      {
        key: "Mod-'",
        run: () => {
          callbacksRef.current.onRun?.();
          return true;
        }
      },
      {
        key: 'Mod-Shift-Enter',
        run: () => {
          callbacksRef.current.onSubmit?.();
          return true;
        }
      }
    ]);

    const javaLinter = linter((view) =>
      parseErrorDiagnostics(view.state.doc, callbacksRef.current.errorText)
    );

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        foldGutter(),
        bracketMatching(),
        closeBrackets(),
        highlightSelectionMatches(),
        lintGutter(),
        java(),
        oneDark,
        autocompletion({ override: [javaStdlibCompletions] }),
        javaLinter,
        runSubmitKeymap,
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          indentWithTab
        ]),
        themeComp.current.of(
          EditorView.theme({
            '&': { height: '100%', fontSize: `${fontSize}px`, backgroundColor: '#13161d' },
            '.cm-scroller': {
              fontFamily: "var(--mono, 'SFMono-Regular', Consolas, Menlo, monospace)",
              lineHeight: '1.55'
            },
            '.cm-gutters': { backgroundColor: '#101319', borderRight: '1px solid #2e3444' }
          })
        ),
        tabComp.current.of([
          EditorState.tabSize.of(tabSize),
          indentUnit.of(' '.repeat(tabSize))
        ]),
        wrapComp.current.of(wordWrap ? EditorView.lineWrapping : []),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            callbacksRef.current.onChange?.(update.state.doc.toString());
          }
        })
      ]
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Sync external value changes (e.g. problem switch, Reset, or loading a past submission)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (value !== current) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value }
      });
    }
  }, [value]);

  // Reconfigure fontSize
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeComp.current.reconfigure(
        EditorView.theme({
          '&': { height: '100%', fontSize: `${fontSize}px`, backgroundColor: '#13161d' },
          '.cm-scroller': {
            fontFamily: "var(--mono, 'SFMono-Regular', Consolas, Menlo, monospace)",
            lineHeight: '1.55'
          },
          '.cm-gutters': { backgroundColor: '#101319', borderRight: '1px solid #2e3444' }
        })
      )
    });
  }, [fontSize]);

  // Reconfigure tabSize
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: tabComp.current.reconfigure([
        EditorState.tabSize.of(tabSize),
        indentUnit.of(' '.repeat(tabSize))
      ])
    });
  }, [tabSize]);

  // Reconfigure wordWrap
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrapComp.current.reconfigure(wordWrap ? EditorView.lineWrapping : [])
    });
  }, [wordWrap]);

  return (
    <div
      ref={hostRef}
      aria-label="Java 21 Code Editor"
      style={{ flex: 1, height: '100%', overflow: 'hidden' }}
    />
  );
}
