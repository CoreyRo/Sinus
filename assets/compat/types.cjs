'use strict';

const SymbolKind = {
  File: 0, Module: 1, Namespace: 2, Package: 3, Class: 4, Method: 5, Property: 6, Field: 7,
  Constructor: 8, Enum: 9, Interface: 10, Function: 11, Variable: 12, Constant: 13,
  String: 14, Number: 15, Boolean: 16, Array: 17, Object: 18, Key: 19, Null: 20,
  EnumMember: 21, Struct: 22, Event: 23, Operator: 24, TypeParameter: 25
};
const DiagnosticSeverity = { Error: 0, Warning: 1, Information: 2, Hint: 3 };
const SignatureHelpTriggerKind = { Invoke: 1, TriggerCharacter: 2, ContentChange: 3 };
const CodeActionTriggerKind = { Invoke: 1, Automatic: 2 };
const DocumentHighlightKind = { Text: 0, Read: 1, Write: 2 };
const DiagnosticTag = { Unnecessary: 1, Deprecated: 2 };
const ConfigurationTarget = { Global: 1, Workspace: 2, WorkspaceFolder: 3 };
const FileType = { Unknown: 0, File: 1, Directory: 2, SymbolicLink: 64 };

class FileSystemError extends Error {
  constructor(messageOrUri, code = 'Unknown') {
    super(messageOrUri?.toString());
    this.name = 'FileSystemError';
    this.code = code;
  }

  static FileNotFound(value) { return new FileSystemError(value, 'FileNotFound'); }
  static FileExists(value) { return new FileSystemError(value, 'FileExists'); }
  static FileNotADirectory(value) { return new FileSystemError(value, 'FileNotADirectory'); }
  static FileIsADirectory(value) { return new FileSystemError(value, 'FileIsADirectory'); }
  static NoPermissions(value) { return new FileSystemError(value, 'NoPermissions'); }
  static Unavailable(value) { return new FileSystemError(value, 'Unavailable'); }
}

class CodeActionKind {
  static Empty = new CodeActionKind('');
  static QuickFix = new CodeActionKind('quickfix');
  static Refactor = new CodeActionKind('refactor');
  static RefactorExtract = CodeActionKind.Refactor.append('extract');
  static RefactorInline = CodeActionKind.Refactor.append('inline');
  static RefactorMove = CodeActionKind.Refactor.append('move');
  static RefactorRewrite = CodeActionKind.Refactor.append('rewrite');
  static Source = new CodeActionKind('source');
  static SourceOrganizeImports = CodeActionKind.Source.append('organizeImports');
  static SourceFixAll = CodeActionKind.Source.append('fixAll');
  static Notebook = new CodeActionKind('notebook');

  constructor(value) { this.value = value; }
  append(parts) { return new CodeActionKind(this.value ? this.value + '.' + parts : parts); }
  contains(other) {
    return !this.value || this.value === other.value || other.value.startsWith(this.value + '.');
  }
  intersects(other) { return this.contains(other) || other.contains(this); }
}

class CodeAction {
  constructor(title, kind) {
    this.title = title;
    this.kind = kind;
  }
}

class CodeLens {
  constructor(range, command) {
    this.range = range;
    this.command = command;
  }
  get isResolved() { return !!this.command; }
}

class DocumentHighlight {
  constructor(range, kind = DocumentHighlightKind.Text) {
    this.range = range;
    this.kind = kind;
  }
}

class DocumentLink {
  constructor(range, target) {
    this.range = range;
    this.target = target;
  }
}

class DiagnosticRelatedInformation {
  constructor(location, message) {
    this.location = location;
    this.message = message;
  }
}

class SnippetString {
  #next = 1;
  constructor(value = '') { this.value = value; }

  appendText(text) {
    this.value += text.replace(/[\\$}]/g, '\\$&');
    return this;
  }

  appendTabstop(number = this.#next++) {
    this.value += '$' + number;
    return this;
  }

  #nested(value) {
    const snippet = new SnippetString();
    snippet.#next = this.#next;
    if (typeof value === 'function') value(snippet);
    else snippet.appendText(value);
    this.#next = snippet.#next;
    return snippet.value;
  }

  appendPlaceholder(value, number = this.#next++) {
    this.value += '${' + number + ':' + this.#nested(value) + '}';
    return this;
  }

  appendChoice(values, number = this.#next++) {
    const choices = values.map(value => value.replace(/[\\,|]/g, '\\$&'));
    this.value += '${' + number + '|' + choices.join(',') + '|}';
    return this;
  }

  appendVariable(name, defaultValue) {
    const fallback = defaultValue === undefined ? '' : ':' + this.#nested(defaultValue);
    this.value += '${' + name + fallback + '}';
    return this;
  }
}

class DocumentSymbol {
  constructor(name, detail, kind, range, selectionRange) {
    if (!name) throw new Error('Document symbol requires a name.');
    if (!range.contains(selectionRange)) throw new Error('Selection range must be contained in the symbol range.');
    this.name = name;
    this.detail = detail;
    this.kind = kind;
    this.range = range;
    this.selectionRange = selectionRange;
    this.children = [];
  }
}

class SignatureHelp {
  constructor() {
    this.signatures = [];
    this.activeSignature = 0;
    this.activeParameter = 0;
  }
}

class SignatureInformation {
  constructor(label, documentation) {
    this.label = label;
    this.documentation = documentation;
    this.parameters = [];
  }
}

class ParameterInformation {
  constructor(label, documentation) {
    this.label = label;
    this.documentation = documentation;
  }
}

class Diagnostic {
  constructor(range, message, severity = DiagnosticSeverity.Error) {
    if (!range || !message) throw new Error('Diagnostic requires a range and message.');
    this.range = range;
    this.message = message;
    this.severity = severity;
  }
}

function createTypes({ Position, Range, Disposable }) {
  class Location {
    constructor(uri, rangeOrPosition) {
      this.uri = uri;
      if (rangeOrPosition instanceof Position) this.range = new Range(rangeOrPosition, rangeOrPosition);
      else if (rangeOrPosition instanceof Range) this.range = rangeOrPosition;
      else throw new TypeError('Location requires a range or position.');
    }
  }

  class SymbolInformation {
    constructor(name, kind, rangeOrContainer, uriOrLocation, containerName) {
      if (!name) throw new Error('Symbol requires a name.');
      this.name = name;
      this.kind = kind;
      if (rangeOrContainer instanceof Range) {
        this.location = new Location(uriOrLocation, rangeOrContainer);
        this.containerName = containerName;
      } else {
        this.location = uriOrLocation;
        this.containerName = rangeOrContainer;
      }
    }
  }

  class EventEmitter {
    #listeners = new Set();
    event = (listener, thisArgs, disposables) => {
      const entry = { listener, thisArgs };
      this.#listeners?.add(entry);
      const subscription = new Disposable(() => { this.#listeners?.delete(entry); });
      disposables?.push(subscription);
      return subscription;
    };

    fire(value) {
      if (!this.#listeners) return;
      for (const entry of [...this.#listeners]) {
        if (!this.#listeners?.has(entry)) continue;
        try { entry.listener.call(entry.thisArgs, value); }
        catch (error) { console.error(error); }
      }
    }

    dispose() { this.#listeners = undefined; }
  }

  class CancellationTokenSource {
    #emitter = new EventEmitter();
    #cancelled = false;
    #disposed = false;

    constructor() {
      const source = this;
      this.token = {
        get isCancellationRequested() { return source.#cancelled; },
        onCancellationRequested(listener, thisArgs, disposables) {
          if (!source.#cancelled) return source.#emitter.event(listener, thisArgs, disposables);
          const timer = setTimeout(() => listener.call(thisArgs), 0);
          const subscription = new Disposable(() => clearTimeout(timer));
          disposables?.push(subscription);
          return subscription;
        }
      };
    }

    cancel() {
      if (this.#cancelled || this.#disposed) return;
      this.#cancelled = true;
      this.#emitter.fire();
      this.#emitter.dispose();
    }

    dispose() {
      this.#disposed = true;
      this.#emitter.dispose();
    }
  }

  return {
    Location, DocumentSymbol, SymbolInformation, SymbolKind, SignatureHelp, SignatureInformation,
    ParameterInformation, SignatureHelpTriggerKind, CancellationTokenSource, EventEmitter, Diagnostic, DiagnosticSeverity,
    DiagnosticRelatedInformation, DiagnosticTag, SymbolTag: { Deprecated: 1 }, CompletionItemTag: { Deprecated: 1 },
    CodeAction, CodeActionKind, CodeActionTriggerKind, CodeLens, DocumentHighlight, DocumentHighlightKind,
    DocumentLink, ConfigurationTarget, FileType, FileSystemError, FilePermission: { Readonly: 1 }, SnippetString
  };
}

module.exports = { createTypes };
