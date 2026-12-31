const vscode = require('vscode');

async function sortLines() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;

  const { document, selection } = editor;
  const first = selection.isEmpty ? 0 : selection.start.line;
  let last = selection.isEmpty ? document.lineCount - 1 : selection.end.line;
  // Keep the final newline outside the edit, including a selection ending at column zero.
  if (selection.isEmpty ? document.lineAt(last).text === '' : selection.end.character === 0) {
    last--;
  }
  if (last <= first) return;

  const range = new vscode.Range(document.lineAt(first).range.start, document.lineAt(last).range.end);
  const original = document.getText(range);
  const eol = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
  const sorted = original.split(eol).sort().join(eol);
  if (sorted === original) return;

  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, range, sorted);
  if (!await vscode.workspace.applyEdit(edit)) {
    await vscode.window.showInformationMessage('Could not apply the sorted lines.');
  }
}

function activate(context) {
  context.subscriptions.push(vscode.commands.registerCommand('vscode-sort-lines.sort', sortLines));
}

module.exports = { activate };
