'use strict';

const vscode = require('vscode');

exports.activate = context => {
  context.subscriptions.push(vscode.languages.registerDocumentFormattingEditProvider('javascript', {
    provideDocumentFormattingEdits(document) {
      const edits = [];
      for (let i = 0; i < document.lineCount; i++) {
        const line = document.lineAt(i);
        const trimmed = line.text.trimEnd();
        if (trimmed !== line.text) edits.push(vscode.TextEdit.replace(line.range, trimmed));
      }
      return edits;
    }
  }));
};
