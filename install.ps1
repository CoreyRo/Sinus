# Install a GitHub release with -Repo OWNER/REPO [-Version TAG], or use -Local DIRECTORY.
[CmdletBinding(DefaultParameterSetName = 'GitHub')]
param(
    [Parameter(Mandatory, ParameterSetName = 'GitHub')]
    [ValidatePattern('^[\w.-]+/[\w.-]+$')]
    [string] $Repo,

    [Parameter(ParameterSetName = 'GitHub')]
    [ValidatePattern('^[\w][\w./+-]*$')]
    [string] $Version = 'latest',

    [Parameter(Mandatory, ParameterSetName = 'Offline')]
    [string] $Local,

    [switch] $Shortcut,
    [switch] $AllowDowngrade
)

$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath "$env:SystemRoot\System32\vcruntime140.dll")) {
    throw 'Install the Microsoft Visual C++ v14 Redistributable (x64) from https://aka.ms/vc14/vc_redist.x64.exe before installing Sinus.'
}
if ($env:OS -ne 'Windows_NT' -or ($env:PROCESSOR_ARCHITEW6432, $env:PROCESSOR_ARCHITECTURE -notcontains 'AMD64')) {
    throw 'Sinus requires Windows x64.'
}
$name = 'Sinus-windows-x86_64.zip'
$programs = Join-Path $env:LOCALAPPDATA 'Programs'
$target = Join-Path $programs 'Sinus'
$stage = Join-Path $programs ([guid]::NewGuid().ToString())
$legacy = Join-Path $programs 'Pulse'
$marker = '.sinus-installed'
$newShortcut = $null

function Test-PortableInstall($folder, $product) {
    $stamp = "$folder\.$product-installed"
    if (!(Test-Path -LiteralPath $stamp -PathType Leaf) -or
        !(Test-Path -LiteralPath "$folder\$product.exe" -PathType Leaf) -or
        (Test-Path -LiteralPath "$folder\.pulse-inno-install") -or
        (Test-Path -LiteralPath "$folder\.sinus-inno-install")) { return $false }
    foreach ($path in $folder, $stamp, "$folder\$product.exe") {
        $item = Get-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
        if (!$item -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return $false }
    }
    return ([string](Get-Content -LiteralPath $stamp -Raw)).Trim() -ceq $product
}

$upgrade = Test-PortableInstall $legacy 'Pulse'
if ((Test-Path -LiteralPath $target) -and !(Test-PortableInstall $target 'Sinus')) {
    throw "Move the existing folder at $target before installing Sinus."
}

New-Item -ItemType Directory -Path $stage -Force | Out-Null
try {
    if ($Shortcut -or $upgrade) {
        $menu = [Environment]::GetFolderPath('Programs')
        $oldShortcut = Join-Path $menu 'Pulse.lnk'
    }
    $migrateShortcut = $false
    if ($upgrade -and (Test-Path -LiteralPath $oldShortcut -PathType Leaf)) {
        $shell = New-Object -ComObject WScript.Shell
        $migrateShortcut = !(Get-Item -LiteralPath $oldShortcut -Force).LinkType -and
            $shell.CreateShortcut($oldShortcut).TargetPath -eq "$legacy\Pulse.exe"
    }
    if ($Shortcut -or $migrateShortcut) {
        $shortcutPath = Join-Path $menu 'Sinus.lnk'
        $shell = New-Object -ComObject WScript.Shell
        if (Test-Path -LiteralPath $shortcutPath) {
            $existing = $shell.CreateShortcut($shortcutPath)
            if ($existing.TargetPath -ne "$target\Sinus.exe") {
                throw "An existing shortcut at $shortcutPath points elsewhere. Rename it or omit -Shortcut."
            }
        } else {
            $newShortcut = Join-Path $stage 'Sinus.lnk'
            $link = $shell.CreateShortcut($newShortcut)
            $link.TargetPath = "$target\Sinus.exe"
            $link.WorkingDirectory = $target
            $link.Save()
        }
    }

    if ($PSCmdlet.ParameterSetName -eq 'GitHub') {
        $Local = $stage
        $download = @('release', 'download', '--repo', $Repo, '--dir', $stage,
                      '--pattern', $name, '--pattern', 'SHA256SUMS.txt')
        if ($Version -ne 'latest') { $download += $Version }
        & gh.exe @download
        if ($LASTEXITCODE) { throw "Could not download Sinus $Version from $Repo." }
    }

    $zip = Join-Path $Local $name
    $pattern = '^([a-fA-F0-9]{64})\s+\*?' + [regex]::Escape($name) + '$'
    $checksums = @(Get-Content -LiteralPath (Join-Path $Local 'SHA256SUMS.txt') |
        ForEach-Object { if ($_ -cmatch $pattern) { $Matches[1] } })
    if ($checksums.Count -ne 1 -or (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $checksums[0]) {
        throw "Missing, duplicate or incorrect SHA256 checksum for $name."
    }

    # Extract into a fresh folder. ZipFile rejects entries outside the destination.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $unpacked = Join-Path $stage 'unpacked'
    [IO.Compression.ZipFile]::ExtractToDirectory((Get-Item -LiteralPath $zip).FullName, $unpacked)
    $app = Join-Path $unpacked 'Sinus'
    foreach ($file in 'Sinus.exe', 'assets\compat\host.cjs', 'assets\compat\api.cjs', 'docs\help.md') {
        if (!(Test-Path -LiteralPath "$app\$file" -PathType Leaf)) { throw "Missing $file in $name." }
    }
    # Early portable builds have only the ownership stamp. Use the version
    # in the verified archive for both local and GitHub installations.
    $previousVersion = "$target\.sinus-version"
    $payloadVersion = "$app\.sinus-version"
    $releasePattern = '^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$'
    $incoming = ''
    if (Test-Path -LiteralPath $payloadVersion -PathType Leaf) {
        $incoming = ([string](Get-Content -LiteralPath $payloadVersion -Raw)).Trim()
        if ($incoming -notmatch $releasePattern) { throw 'Invalid version in Windows archive.' }
    }
    if (Test-Path -LiteralPath $previousVersion) {
        $versionFile = Get-Item -LiteralPath $previousVersion -Force
        if ($versionFile.PSIsContainer -or $versionFile.LinkType) { throw 'Invalid installed version file.' }
        $current = ([string](Get-Content -LiteralPath $previousVersion -Raw)).Trim()
        if ($current -notmatch $releasePattern) { throw 'Invalid installed version. Check the .sinus-version file.' }
        if (!$incoming -or [version]$incoming -lt [version]$current) {
            $requested = if ($incoming) { $incoming } else { 'an earlier unversioned build' }
            $warning = "Downgrade from Sinus $current to $requested. Earlier builds may not read newer settings or history."
            if (!$AllowDowngrade) { throw "$warning Back up your Pulse profile and pass -AllowDowngrade to proceed." }
            Write-Warning $warning
        }
    }
    Set-Content -LiteralPath "$app\$marker" -Value 'Sinus' -Encoding ASCII

    # Replace only package files. Keep user additions in their original folders.
    $files = @(Get-ChildItem -LiteralPath $app -File -Recurse -Force |
        ForEach-Object { $_.FullName.Substring($app.Length + 1) })
    $legacyFiles = @('Pulse.exe', '.pulse-installed', 'assets\Pulse.ico', 'assets\Pulse.svg',
                     'assets\Plasma.svg', 'assets\Plasma-icon.svg') + @($files | Where-Object { $_ -notin 'Sinus.exe', $marker })
    $backups = @{}
    $installed = [Collections.Generic.List[string]]::new()
    $previous = "$stage.previous"
    [void][IO.Directory]::CreateDirectory($previous)
    try {
        foreach ($folder in $target, $legacy) {
            if ($folder -eq $legacy -and !$upgrade) { continue }
            if (!(Test-Path -LiteralPath $folder)) { continue }
            $owned = if ($folder -eq $legacy) { $legacyFiles } else { $files + '.sinus-version' }
            foreach ($item in @(Get-ChildItem -LiteralPath $folder -Recurse -Force)) {
                if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                    throw "Move the link at $($item.FullName) before updating."
                }
                if ($item.PSIsContainer) { continue }
                $relative = $item.FullName.Substring($folder.Length + 1)
                if ($relative -notin $owned) { continue }
                $saved = Join-Path $previous ([guid]::NewGuid().ToString())
                [IO.File]::Move($item.FullName, $saved)
                $backups[$item.FullName] = $saved
            }
        }
        foreach ($file in $files) {
            $path = Join-Path $target $file
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path))
            [IO.File]::Move("$app\$file", $path)
            $installed.Add($path)
        }
        if ($newShortcut) {
            [IO.File]::Move($newShortcut, $shortcutPath)
            $installed.Add($shortcutPath)
        }
        if ($migrateShortcut) { [IO.File]::Delete($oldShortcut) }
    } catch {
        foreach ($path in $installed) { [IO.File]::Delete($path) }
        foreach ($path in $backups.Keys) { [IO.File]::Move($backups[$path], $path) }
        [IO.Directory]::Delete($previous)
        throw
    }
    Remove-Item -LiteralPath $previous -Recurse -Force
    if ($upgrade) {
        foreach ($folder in @(Get-ChildItem -LiteralPath $legacy -Directory -Recurse -Force |
                Sort-Object FullName -Descending | ForEach-Object FullName) + $legacy) {
            if (![IO.Directory]::GetFileSystemEntries($folder).Length) {
                [IO.Directory]::Delete($folder)
            }
        }
    }
    Write-Information 'Sinus | Written in Blood | Includes the Serum IDE' -InformationAction Continue
    Write-Output "Installed $target\Sinus.exe"
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
}
