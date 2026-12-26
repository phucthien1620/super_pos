; WIN-1 đợt 3 · Bộ cài Super POS (Inno Setup 6). build.ps1 dựng thư mục SuperPOS rồi gọi:
;   ISCC.exe /DSposSrc=<out>\SuperPOS /DSposOut=<out> /DSposVer=2026.12.25 deploy\windows\SuperPOS.iss  →  SuperPOS-Setup-<Ver>.exe
; Chạy trên máy đã cài = CẬP NHẬT (tự nhận ra: có %ProgramData%\SuperPOS\config.env): sao lưu truoc-capnhat → dừng dịch vụ → thay
; chương trình → bật lại (start tự migrate). Gỡ: hỏi xoá dữ liệu, mặc định GIỮ.
; Cài im lặng (kiểm thử tự động):
;   SuperPOS-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /IP=127.0.0.1 /OWNER="Chủ" /PINFILE=C:\pin.txt [/EXTRA=D:\]
;   gỡ: "C:\Program Files\SuperPOS\unins000.exe" /VERYSILENT [/XOADULIEU]
; Mọi bước thật làm bằng spos_win.py (đã kiểm riêng); file này chỉ hỏi, gọi lệnh, báo lỗi. Nhật ký: %ProgramData%\SuperPOS\logs\cai-*.log

#ifndef SposSrc
  #define SposSrc "..\..\out-win\SuperPOS"
#endif
#ifndef SposOut
  #define SposOut "..\..\out-win"
#endif
#ifndef SposVer
  #define SposVer "0.0.0"
#endif

[Setup]
AppId={{6F1C2B9E-8A41-4C55-9E2B-5B3D0A7C1E21}
AppName=Super POS
AppVersion={#SposVer}
AppVerName=Super POS {#SposVer}
AppPublisher=Super POS
DefaultDirName={autopf}\SuperPOS
DisableDirPage=yes
DisableProgramGroupPage=yes
DefaultGroupName=Super POS
OutputDir={#SposOut}
OutputBaseFilename=SuperPOS-Setup-{#SposVer}
Compression=lzma2/normal
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
PrivilegesRequired=admin
WizardStyle=modern
UninstallDisplayName=Super POS
UninstallDisplayIcon={app}\python\python.exe
SetupLogging=yes
CloseApplications=yes

[Languages]
; câu nào bản dịch thiếu thì lấy tiếng Anh (Default.isl), không làm hỏng biên dịch
Name: "vi"; MessagesFile: "compiler:Default.isl,Vietnamese.isl"

[Files]
Source: "{#SposSrc}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\Quản lý Super POS"; Filename: "{app}\python\python.exe"; Parameters: """{app}\quanly.py"""; WorkingDir: "{app}"; Comment: "Trạng thái, sao lưu, khôi phục, đổi IP, khoá Print Agent, gom nhật ký"
Name: "{group}\Mở Super POS"; Filename: "{commonappdata}\SuperPOS\Mo Super POS.url"
Name: "{group}\Hướng dẫn sau khi cài (địa chỉ, mã QR)"; Filename: "{commonappdata}\SuperPOS\xong.html"

[Run]
Filename: "{commonappdata}\SuperPOS\xong.html"; Description: "Mở trang hướng dẫn (địa chỉ bán hàng, mã QR cho điện thoại)"; Flags: postinstall shellexec skipifsilent nowait

[UninstallRun]
Filename: "{app}\python\python.exe"; Parameters: """{app}\spos_win.py"" --data ""{commonappdata}\SuperPOS"" dichvu go"; Flags: runhidden waituntilterminated; RunOnceId: "dichvu"
Filename: "{app}\python\python.exe"; Parameters: """{app}\spos_win.py"" --data ""{commonappdata}\SuperPOS"" tuonglua-xoa"; Flags: runhidden waituntilterminated; RunOnceId: "tuonglua"

[UninstallDelete]
; file sinh khi chạy (winsw.xml, __pycache__, nhật ký WinSW cũ): dữ liệu ở %ProgramData% không nằm đây
Type: filesandordirs; Name: "{app}"

[Code]
var
  IpPage, ExtraPage, OwnerPage: TInputQueryWizardPage;
  HasData, HadApp, Failed: Boolean;
  DetIp, SIp, SOwner, SPin, SExtra: String;   { cài im lặng: giá trị lấy từ tham số /IP /OWNER /PINFILE /EXTRA }

function DataDir: String;
begin
  Result := ExpandConstant('{commonappdata}\SuperPOS');
end;

function Param(Name: String): String;
begin
  Result := ExpandConstant('{param:' + Name + '|}');
end;

{ Chạy spos_win.py (bản trong AppDir), ghi đầu ra vào logs\cai-<Log>.log. Trả mã thoát. }
function RunPy(AppDir, Args, LogName: String): Integer;
var
  Lf, Cmd: String;
  Code: Integer;
begin
  ForceDirectories(DataDir + '\logs');
  Lf := DataDir + '\logs\cai-' + LogName + '.log';
  Cmd := '/C ""' + AppDir + '\python\python.exe" "' + AppDir + '\spos_win.py" --data "' + DataDir + '" ' + Args + ' > "' + Lf + '" 2>&1"';
  if not Exec(ExpandConstant('{cmd}'), Cmd, AppDir, SW_HIDE, ewWaitUntilTerminated, Code) then
    Code := -1;
  Log(Format('spos_win.py %s → mã %d (nhật ký %s)', [Args, Code, Lf]));
  Result := Code;
end;

function Tail(LogName: String): String;
var
  S: AnsiString;
  T: String;
  Start: Integer;
begin
  Result := '';
  if LoadStringFromFile(DataDir + '\logs\cai-' + LogName + '.log', S) then begin
    T := String(S);
    Start := Length(T) - 600;
    if Start < 1 then Start := 1;
    Result := Copy(T, Start, 601);
  end;
end;

procedure Fail(Msg, LogName: String);
begin
  Failed := True;
  SaveStringToFile(DataDir + '\logs\cai-LOI.txt', Msg + #13#10 + Tail(LogName) + #13#10, True);
  if not WizardSilent then
    MsgBox(Msg + #13#10#13#10 + Tail(LogName) + #13#10#13#10 + 'Nhật ký: ' + DataDir + '\logs\cai-' + LogName + '.log' + #13#10 +
      'Gửi nhật ký cho người hỗ trợ: menu Start › Quản lý Super POS › Gom nhật ký.', mbError, MB_OK);
end;

{ PIN như core/pin.py weak(): đúng 6 chữ số, không quá 2 chữ số khác nhau, không phải dãy liên tiếp }
function WeakPin(P: String): String;
var
  I, Up, Down, Distinct: Integer;
  Seen: String;
begin
  Result := '';
  if Length(P) <> 6 then begin Result := 'PIN phải đúng 6 chữ số'; exit; end;
  Seen := '';
  for I := 1 to 6 do begin
    if (P[I] < '0') or (P[I] > '9') then begin Result := 'PIN phải đúng 6 chữ số'; exit; end;
    if Pos(P[I], Seen) = 0 then Seen := Seen + P[I];
  end;
  Distinct := Length(Seen);
  if Distinct <= 2 then begin Result := 'PIN quá đơn giản (lặp lại chữ số)'; exit; end;
  Up := 0; Down := 0;
  for I := 2 to 6 do begin
    if Ord(P[I]) - Ord(P[I - 1]) = 1 then Up := Up + 1;
    if Ord(P[I - 1]) - Ord(P[I]) = 1 then Down := Down + 1;
  end;
  if (Up = 5) or (Down = 5) then Result := 'PIN là dãy số liên tiếp';
end;

function ValidIp(S: String): Boolean;
var
  I, N, Dots, Num: Integer;
begin
  Result := False; Dots := 0; N := 0; Num := 0;
  for I := 1 to Length(S) do begin
    if S[I] = '.' then begin
      if N = 0 then exit;
      Dots := Dots + 1; N := 0; Num := 0;
    end else if (S[I] >= '0') and (S[I] <= '9') then begin
      N := N + 1; Num := Num * 10 + Ord(S[I]) - Ord('0');
      if (N > 3) or (Num > 255) then exit;
    end else exit;
  end;
  Result := (Dots = 3) and (N > 0);
end;

{ Kiểm từng trang; trả '' nếu đúng, không thì câu báo lỗi. Dùng chung cho trang (bấm Tiếp) và cài im lặng (tham số). }
function CheckIp(Ip: String): String;
begin
  Result := '';
  if not ValidIp(Ip) then Result := 'IP không đúng dạng (VD 192.168.1.10).';
end;

function CheckExtra(X: String): String;
begin
  Result := '';
  if (X <> '') and not DirExists(ExtractFileDrive(X) + '\') then
    Result := 'Không thấy ổ ' + ExtractFileDrive(X) + '. Bỏ trống nếu không có ổ khác.';
end;

function CheckOwner(Name, Pin, Pin2: String): String;
begin
  Result := '';
  if (Name = '') or (Pos('"', Name) > 0) then Result := 'Nhập tên Chủ (không dùng dấu ngoặc kép).'
  else begin
    Result := WeakPin(Pin);
    if (Result = '') and (Pin <> Pin2) then Result := 'Hai lần nhập PIN không khớp.';
  end;
end;

{ IP mạng đang dùng (hỏi hệ điều hành đi ra mạng bằng IP nào, không gửi gì) + RAM, bằng PowerShell }
procedure Detect(var Ip: String; var RamGb: Integer);
var
  Ps, OutF: String;
  S: AnsiString;
  Code, P: Integer;
begin
  Ip := '127.0.0.1'; RamGb := 8;
  Ps := ExpandConstant('{tmp}\do.ps1');
  OutF := ExpandConstant('{tmp}\do.txt');
  SaveStringToFile(Ps,
    '$u = New-Object Net.Sockets.UdpClient; try { $u.Connect(''8.8.8.8'', 80); $ip = $u.Client.LocalEndPoint.Address.ToString() } catch { $ip = ''127.0.0.1'' }' + #13#10 +
    '$gb = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)' + #13#10 +
    'Set-Content -Path ''' + OutF + ''' -Value "$ip $gb" -Encoding ascii' + #13#10, False);
  if Exec('powershell.exe', '-NoProfile -ExecutionPolicy Bypass -File "' + Ps + '"', '', SW_HIDE, ewWaitUntilTerminated, Code) and
     LoadStringFromFile(OutF, S) then begin
    S := Trim(S);
    P := Pos(' ', S);
    if P > 0 then begin
      Ip := Copy(S, 1, P - 1);
      RamGb := StrToIntDef(Copy(S, P + 1, 10), 8);
    end;
  end;
end;

function InitializeSetup: Boolean;
var
  Free, Total: Int64;
  S: AnsiString;
  E: String;
begin
  Result := True;
  HasData := FileExists(DataDir + '\config.env');
  HadApp := FileExists(ExpandConstant('{autopf}\SuperPOS\spos_win.py'));
  { Cài im lặng trên máy mới: kiểm tham số NGAY (trang hỏi không hiện, nếu để trang kiểm thì bộ cài đứng mãi ở trang đó) }
  if WizardSilent and not HasData then begin
    SIp := Trim(Param('IP')); SOwner := Trim(Param('OWNER')); SExtra := Trim(Param('EXTRA')); SPin := '';
    if (Param('PINFILE') <> '') and LoadStringFromFile(Param('PINFILE'), S) then SPin := Trim(String(S));
    E := CheckOwner(SOwner, SPin, SPin);
    if (E = '') and (SIp <> '') then E := CheckIp(SIp);
    if E = '' then E := CheckExtra(SExtra);
    if E <> '' then begin
      ForceDirectories(DataDir + '\logs');
      SaveStringToFile(DataDir + '\logs\cai-LOI.txt', 'Tham số cài im lặng: ' + E + #13#10, True);
      Log('Tham số cài im lặng sai: ' + E);
      Result := False;
      exit;
    end;
  end;
  if GetSpaceOnDisk64(ExtractFileDrive(ExpandConstant('{commonappdata}')) + '\', Free, Total) and (Free < Int64(10) * 1024 * 1024 * 1024) then begin
    SuppressibleMsgBox('Ổ đĩa ' + ExtractFileDrive(ExpandConstant('{commonappdata}')) + ' còn dưới 10 GB trống. Dọn bớt rồi cài lại.', mbError, MB_OK, IDOK);
    Result := False;
  end;
end;

procedure InitializeWizard;
var
  Ram: Integer;
begin
  Detect(DetIp, Ram);
  if (Ram < 4) and not HasData then
    SuppressibleMsgBox(Format('Máy này có %d GB RAM (nên có từ 4 GB, tốt nhất 8 GB). Vẫn cài được nhưng có thể chậm khi nhiều máy quầy cùng bán.', [Ram]),
      mbInformation, MB_OK, IDOK);

  IpPage := CreateInputQueryPage(wpWelcome, 'Địa chỉ máy chủ',
    'Máy quầy và điện thoại mở phần mềm qua địa chỉ này.',
    'Bộ cài đã điền IP máy này đang dùng. Nên cắm dây mạng (LAN) vào modem và đặt IP này CỐ ĐỊNH trong modem ' +
    '(mục DHCP reservation / Static lease), để IP không tự đổi.');
  IpPage.Add('IP máy chủ trong mạng cửa hàng:', False);
  IpPage.Values[0] := DetIp;
  if SIp <> '' then IpPage.Values[0] := SIp;

  ExtraPage := CreateInputQueryPage(IpPage.ID, 'Sao lưu thêm (tuỳ chọn)',
    'Mỗi đêm sao lưu vào ổ C. Có thêm ổ D: hoặc ổ cứng ngoài thì chép thêm một bản sang đó.',
    'Bỏ trống nếu máy chỉ có một ổ. Ví dụ: D:\');
  ExtraPage.Add('Thư mục sao lưu thêm:', False);

  OwnerPage := CreateInputQueryPage(ExtraPage.ID, 'Tạo tài khoản Chủ',
    'Chủ đăng nhập bằng tên này và PIN 6 số.',
    'Dùng tên thật (VD Chú Tư). PIN không được là dãy liên tiếp (123456) hay lặp lại (111111). Không đưa PIN cho người khác.');
  OwnerPage.Add('Tên Chủ:', False);
  OwnerPage.Add('PIN 6 số:', True);
  OwnerPage.Add('Nhập lại PIN:', True);
  if WizardSilent then begin
    ExtraPage.Values[0] := SExtra;
    OwnerPage.Values[0] := SOwner; OwnerPage.Values[1] := SPin; OwnerPage.Values[2] := SPin;
  end;
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  { đã có dữ liệu (cập nhật / cài lại sau khi gỡ giữ dữ liệu): giữ IP, Chủ, khoá cũ }
  Result := HasData and ((PageID = IpPage.ID) or (PageID = ExtraPage.ID) or (PageID = OwnerPage.ID));
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  E: String;
begin
  Result := True;
  if WizardSilent then exit;   { im lặng: đã kiểm ở InitializeSetup. MsgBox bị tắt mà trả False thì bộ cài treo }
  E := '';
  if CurPageID = IpPage.ID then begin
    IpPage.Values[0] := Trim(IpPage.Values[0]);
    E := CheckIp(IpPage.Values[0]);
  end else if CurPageID = ExtraPage.ID then
    E := CheckExtra(Trim(ExtraPage.Values[0]))
  else if CurPageID = OwnerPage.ID then begin
    OwnerPage.Values[0] := Trim(OwnerPage.Values[0]);
    E := CheckOwner(OwnerPage.Values[0], OwnerPage.Values[1], OwnerPage.Values[2]);
  end;
  if E <> '' then begin
    MsgBox(E, mbError, MB_OK);
    Result := False;
  end;
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo, MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
begin
  if HasData then
    Result := 'CẬP NHẬT Super POS (giữ nguyên dữ liệu, IP, tài khoản).' + NewLine +
      'Trước khi thay sẽ sao lưu dữ liệu hiện tại (truoc-capnhat-…), dừng phần mềm khoảng 1–2 phút.'
  else
    Result := 'Cài mới Super POS' + NewLine + Space + 'Máy chủ: ' + IpPage.Values[0] + NewLine + Space + 'Chủ: ' + OwnerPage.Values[0] + NewLine +
      Space + 'Sao lưu thêm: ' + Trim(ExtraPage.Values[0]) + NewLine + NewLine +
      'Bộ cài sẽ: mở tường lửa cho máy quầy, tắt chế độ ngủ của máy, cài 2 dịch vụ tự chạy khi bật máy.';
end;

{ CẬP NHẬT: sao lưu bằng bản ĐANG cài rồi dừng dịch vụ, trước khi thay file (python.exe / postgres.exe đang mở thì không thay được) }
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  App: String;
begin
  Result := '';
  if HasData and HadApp then begin
    App := ExpandConstant('{autopf}\SuperPOS');
    WizardForm.PreparingLabel.Caption := 'Đang sao lưu dữ liệu hiện tại…';
    if RunPy(App, 'saoluu --tag truoc-capnhat', 'saoluu') <> 0 then begin
      Result := 'Không sao lưu được dữ liệu hiện tại nên CHƯA cập nhật gì (phần mềm vẫn chạy bản cũ).' + #13#10 + Tail('saoluu');
      exit;
    end;
    if RunPy(App, 'dichvu dung', 'dung') <> 0 then
      Result := 'Không dừng được phần mềm để cập nhật (chưa thay gì). Khởi động lại máy rồi chạy lại bộ cài.' + #13#10 + Tail('dung');
  end;
end;

procedure Step(Msg: String);
begin
  WizardForm.StatusLabel.Caption := Msg;
  Log(Msg);
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  App, Ip, Owner, Pin, PinFile, Extra, Args: String;
  Code: Integer;
begin
  if CurStep <> ssPostInstall then exit;
  App := ExpandConstant('{app}');
  if not HasData then begin
    { cài im lặng: InitializeWizard đã điền tham số vào các trang }
    Ip := Trim(IpPage.Values[0]); Owner := Trim(OwnerPage.Values[0]); Pin := OwnerPage.Values[1]; Extra := Trim(ExtraPage.Values[0]);
    Step('Đang tạo cơ sở dữ liệu và tài khoản Chủ…');
    Args := 'init --ip ' + Ip;
    if Owner <> '' then begin
      PinFile := ExpandConstant('{tmp}\pin.txt');  { thư mục tạm của bộ cài, spos_win.py đọc xong xoá ngay }
      SaveStringToFile(PinFile, Pin, False);
      Args := Args + ' --owner "' + Owner + '" --pin-file "' + PinFile + '"';
    end;
    if Extra <> '' then Args := Args + ' --backup-extra "' + Extra + '"';
    Code := RunPy(App, Args, 'init');
    DeleteFile(PinFile);
    if Code <> 0 then begin Fail('Tạo cơ sở dữ liệu / tài khoản Chủ bị lỗi.', 'init'); exit; end;
  end else if not HadApp then begin
    { cài lại sau khi gỡ (đã giữ dữ liệu): bật riêng dịch vụ CSDL, sao lưu bằng bản mới, rồi mới bật phần mềm (migrate) }
    Step('Đang sao lưu dữ liệu cũ…');
    if RunPy(App, 'dichvu cai --chi-csdl', 'csdl') <> 0 then begin Fail('Không bật được cơ sở dữ liệu cũ.', 'csdl'); exit; end;
    if RunPy(App, 'saoluu --tag truoc-capnhat', 'saoluu') <> 0 then begin Fail('Không sao lưu được dữ liệu cũ: dừng ở đây, chưa bật phần mềm.', 'saoluu'); exit; end;
  end;

  Step('Đang mở tường lửa và tắt chế độ ngủ…');
  Code := RunPy(App, 'may-chu', 'maychu');
  if (Code = 3) and not WizardSilent then begin
    if MsgBox('Mạng của máy này đang để "Công cộng" (Public): máy quầy và điện thoại sẽ KHÔNG vào được.' + #13#10#13#10 +
              'Chuyển sang "Riêng tư" (Private)? Chọn Có nếu đây là mạng của cửa hàng.', mbConfirmation, MB_YESNO) = IDYES then
      RunPy(App, 'mang-rieng', 'mang');
  end else if (Code <> 0) and (Code <> 3) then
    Fail('Mở tường lửa bị lỗi (máy quầy có thể không vào được). Vẫn tiếp tục cài.', 'maychu');

  Step('Đang cài và bật dịch vụ…');
  if RunPy(App, 'dichvu cai', 'dichvu') <> 0 then begin Fail('Cài dịch vụ bị lỗi.', 'dichvu'); exit; end;
  Step('Đang chờ phần mềm chạy…');
  if RunPy(App, 'cho-len', 'cholen') <> 0 then begin
    if HasData then Fail('Phần mềm chưa chạy sau khi cập nhật. Bản sao lưu truoc-capnhat-… vẫn còn trong thư mục backups.', 'cholen')
    else Fail('Phần mềm chưa chạy.', 'cholen');
    exit;
  end;
  RunPy(App, 'xong', 'xong');
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Del: Boolean;
begin
  if CurUninstallStep <> usPostUninstall then exit;
  if not DirExists(DataDir) then exit;
  if UninstallSilent then
    Del := Pos('/XOADULIEU', Uppercase(GetCmdTail)) > 0
  else
    Del := (MsgBox('Đã gỡ chương trình. Dữ liệu bán hàng (hàng hoá, hoá đơn, sao lưu) vẫn GIỮ ở ' + DataDir + ', cài lại là dùng tiếp.' + #13#10#13#10 +
                   'Có muốn XOÁ LUÔN dữ liệu không? (Chọn Không nếu không chắc)', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES) and
           (MsgBox('XOÁ HẲN toàn bộ dữ liệu và bản sao lưu trên máy này? Không lấy lại được.', mbError, MB_YESNO or MB_DEFBUTTON2) = IDYES);
  if Del then
    DelTree(DataDir, True, True, True);
end;
