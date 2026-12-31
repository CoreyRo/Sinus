const vscode = require('vscode');

function activate(context) {
  const command = vscode.commands.registerCommand('vscode-command.uppercase', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const { document, selection } = editor;
    const range = selection.isEmpty ? document.lineAt(selection.active.line).range : selection;
    const uppercase = document.getText(range).toUpperCase();
    const applied = await editor.edit(edit => edit.replace(range, uppercase));
    if (applied) {
      await vscode.window.showInformationMessage(
        selection.isEmpty ? 'Uppercased line.' : 'Uppercased selection.'
      );
    }
  });
  context.subscriptions.push(command);
}

module.exports = { activate };
