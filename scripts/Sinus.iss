[Setup]
; Keep the original uninstall registration so existing installations upgrade in place.
AppId=CoreyRo.Pulse.Desktop
AppName=Sinus
AppVersion={#SinusVersion}
VersionInfoVersion={#SinusVersion}.0
AppPublisher=Corey Rodems
VersionInfoDescription=Sinus + Serum IDE Setup
DefaultDirName={localappdata}\Programs\Sinus Desktop
DisableDirPage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputBaseFilename=Sinus-Setup-windows-x86_64
SetupIconFile={#Payload}\assets\Sinus.ico
WizardStyle=modern
DisableWelcomePage=no
WizardImageFile=artwork\wizard.bmp,artwork\wizard@2x.bmp,artwork\wizard@3x.bmp
WizardSmallImageFile=artwork\wizard-small.bmp,artwork\wizard-small@2x.bmp,artwork\wizard-small@3x.bmp
UninstallDisplayIcon={app}\Sinus.exe
Compression=lzma2
SolidCompression=yes
CloseApplications=no
DisableProgramGroupPage=yes

[Messages]
WelcomeLabel1=Welcome to Sinus
WelcomeLabel2=Install Sinus {#SinusVersion} with the built-in Serum IDE for your Windows account.%n%nIf Sinus is running, close it before you continue.%n%nWritten in Blood by Corey Rodems.
FinishedHeadingLabel=Sinus is ready
FinishedLabel=Open Sinus and enter the full path to your project folder in chat. Then choose View > Serum IDE to edit your files.
FinishedLabelNoIcons=Open Sinus.exe in your installation folder. Enter the full path to your project folder in chat, then choose View > Serum IDE.

[Tasks]
Name: "startmenu"; Description: "Create a Start menu shortcut"

[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
Type: files; Name: "{app}\Pulse.exe"; Check: LegacyInstall
Type: files; Name: "{app}\assets\Pulse.svg"; Check: LegacyInstall
Type: files; Name: "{app}\assets\Plasma.svg"; Check: LegacyInstall
Type: files; Name: "{app}\assets\Plasma-icon.svg"; Check: LegacyInstall
Type: files; Name: "{app}\assets\Pulse.ico"; Check: LegacyInstall
Type: files; Name: "{userprograms}\Pulse Desktop\Pulse.lnk"; Check: LegacyInstall
Type: dirifempty; Name: "{userprograms}\Pulse Desktop"; Check: LegacyInstall
Type: files; Name: "{app}\.pulse-inno-install"; Check: LegacyInstall

[Icons]
Name: "{userprograms}\Sinus Desktop\Sinus"; Filename: "{app}\Sinus.exe"; WorkingDir: "{app}"; Tasks: startmenu

[Code]
function LegacyInstall: Boolean;
var
  Owner: AnsiString;
  RegisteredDir: String;
begin
  Result := RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\CoreyRo.Pulse.Desktop_is1',
              'InstallLocation', RegisteredDir) and
            (CompareText(RemoveBackslashUnlessRoot(RegisteredDir), RemoveBackslashUnlessRoot(ExpandConstant('{app}'))) = 0) and
            LoadStringFromFile(ExpandConstant('{app}\.pulse-inno-install'), Owner) and
            (Trim(String(Owner)) = 'CoreyRo/Pulse');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Target: String;
  RegisteredDir: String;
  Entry: TFindRec;
  Owner: AnsiString;
  RuntimeInstalled: Cardinal;
  InstalledVersion: String;
  InstalledNumber, CandidateNumber: Int64;
begin
  if not RegQueryDWordValue(HKLM32, 'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64',
      'Installed', RuntimeInstalled) or (RuntimeInstalled <> 1) then begin
    Result := 'Sinus requires the Microsoft Visual C++ v14 Redistributable (x64). ' +
              'Install it from https://aka.ms/vc14/vc_redist.x64.exe and retry setup.';
    exit;
  end;
  Target := ExpandConstant('{app}');
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\CoreyRo.Pulse.Desktop_is1',
      'InstallLocation', RegisteredDir) and
      (CompareText(RemoveBackslashUnlessRoot(RegisteredDir), RemoveBackslashUnlessRoot(Target)) <> 0) then begin
    Result := 'Sinus Desktop is already registered in ' + RegisteredDir +
              '. Update it there, or uninstall it before choosing another folder.';
    exit;
  end;
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\CoreyRo.Pulse.Desktop_is1',
      'DisplayVersion', InstalledVersion) and
      StrToVersion(InstalledVersion, InstalledNumber) and StrToVersion('{#SinusVersion}', CandidateNumber) and
      (ComparePackedVersion(InstalledNumber, CandidateNumber) > 0) then begin
    Result := 'Downgrade from Sinus ' + InstalledVersion + ' to {#SinusVersion} can affect saved settings and history. ' +
              'Back up the Pulse profile and run setup with /ALLOWDOWNGRADE=yes to continue.';
    if CompareText(ExpandConstant('{param:ALLOWDOWNGRADE|no}'), 'yes') <> 0 then exit;
    Log('Explicitly authorized downgrade from ' + InstalledVersion + ' to {#SinusVersion}.');
    Result := '';
  end;
  if LegacyInstall then exit;
  if LoadStringFromFile(AddBackslash(Target) + '.sinus-inno-install', Owner) and
     (Trim(String(Owner)) = 'CoreyRo/Sinus') then exit;
  if FindFirst(AddBackslash(Target) + '*', Entry) then
  try
    repeat
      if (Entry.Name <> '.') and (Entry.Name <> '..') then begin
        Result := 'Choose an empty folder or an existing Sinus Desktop installer folder.';
        exit;
      end;
    until not FindNext(Entry);
  finally
    FindClose(Entry);
  end;
end;
