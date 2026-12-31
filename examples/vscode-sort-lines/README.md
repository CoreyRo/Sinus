# Sort Lines

This CommonJS extension uses `WorkspaceEdit.replace` and `workspace.applyEdit` to sort lines in the active editor. It needs no build step or npm dependencies.

1. Open a file in Serum IDE. Try typing `pear`, `apple` and `plum` on separate lines. Leave the selection empty to sort the whole file.
2. Open **Extensions > Import VS Code extension**, enter the full path to this folder and select **Preview**.
3. Select **Review…** beside **Sort Lines**. Review the code and active file, then choose **Trust and run once**. The buffer should read `apple`, `pear`, `plum` on separate lines. Review before saving.

To try it in VS Code, run `code --extensionDevelopmentPath="./examples/vscode-sort-lines"` from the Sinus checkout. Open a file in the new window and run **Sort Lines** from the Command Palette. To sort part of a file, select text across the desired lines. The command includes each touched line in full and excludes a line where the selection ends at column zero.

Sorting uses JavaScript's stable, case-sensitive UTF-16 order. It preserves duplicates, indentation, LF or CRLF endings and the presence or absence of a final newline.
