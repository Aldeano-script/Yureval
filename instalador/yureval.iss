; Instalador de Yureval para Windows (se compila solo en GitHub Actions)
#define AppVer GetEnv("YUREVAL_VERSION")
#if AppVer == ""
  #define AppVer "1.0.0"
#endif

[Setup]
AppId={{7E4B2C1A-6F3D-4B8E-9A51-59B2E1D0A0F7}
AppName=Yureval
AppVersion={#AppVer}
AppPublisher=Yureval
DefaultDirName={localappdata}\Programs\Yureval
DefaultGroupName=Yureval
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=..\salida
OutputBaseFilename=Yureval-Instalador
SetupIconFile=..\web\icons\yureval.ico
UninstallDisplayIcon={app}\Yureval.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "escritorio"; Description: "Crear un acceso directo en el Escritorio"; GroupDescription: "Accesos directos:"

[Files]
Source: "..\dist\Yureval\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Yureval"; Filename: "{app}\Yureval.exe"; AppUserModelID: "Yureval.App"
Name: "{userdesktop}\Yureval"; Filename: "{app}\Yureval.exe"; AppUserModelID: "Yureval.App"; Tasks: escritorio

[Run]
Filename: "{app}\Yureval.exe"; Description: "Abrir Yureval"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
