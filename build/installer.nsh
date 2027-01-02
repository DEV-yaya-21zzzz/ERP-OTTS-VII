; ERP-OTTS Custom NSIS Script — OTTS Groupe
; Implements:
;   1. Bilingual Arabic (RTL) / French (LTR) messages
;   2. Automatic non-system drive detection (avoids OS drive C: for fresh installs)
;   3. Safety confirmation if user manually chooses the OS drive when a secondary drive exists
;   4. Persistent data-location.txt marker pointing to $INSTDIR\data on non-system drives
;      (only when no legacy %APPDATA%\erp-otts\database.sqlite already exists)

!include "FileFunc.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER

Var SystemDrive
Var BestDataDrive
Var BestDataDriveSpaceMB
Var HasSecondaryDrive
Var IsUpgradeInstall
Var ChosenDrive

; Callback for ${GetDrives}: finds the first writable non-system drive with >= 500 MB free
Function _CheckCandidateDrive
  ; $9 = drive root (e.g. "D:\")
  ; Skip floppy letters A: and B:
  StrCpy $0 $9 2
  ${If} $0 == "A:"
  ${OrIf} $0 == "B:"
    Push $0
    Return
  ${EndIf}

  ; Skip the Windows OS system drive
  ${If} $0 == $SystemDrive
    Push $0
    Return
  ${EndIf}

  ; Skip if we already selected a valid drive
  ${If} $BestDataDrive != ""
    Push $0
    Return
  ${EndIf}

  ; Check free space in MB (require at least 500 MB)
  ${DriveSpace} $9 "/D=F /S=M" $1
  ${If} $1 >= 500
    StrCpy $BestDataDrive $0
    StrCpy $BestDataDriveSpaceMB $1
    StrCpy $HasSecondaryDrive "1"
    StrCpy $0 "StopGetDrives"
  ${EndIf}

  Push $0
FunctionEnd

!macro customInit
  ; Determine Windows OS drive (e.g. "C:")
  StrCpy $SystemDrive $WINDIR 2
  StrCpy $BestDataDrive ""
  StrCpy $BestDataDriveSpaceMB "0"
  StrCpy $HasSecondaryDrive "0"
  StrCpy $IsUpgradeInstall "0"

  ; Check whether this is an upgrade of an existing installation
  ReadRegStr $0 HKCU "Software\${APP_GUID}" "InstallLocation"
  ${If} $0 != ""
    StrCpy $IsUpgradeInstall "1"
  ${Else}
    ReadRegStr $0 HKLM "Software\${APP_GUID}" "InstallLocation"
    ${If} $0 != ""
      StrCpy $IsUpgradeInstall "1"
    ${EndIf}
  ${EndIf}

  ; Scan fixed secondary drives first, then removable/external drives
  ${GetDrives} "HDD" "_CheckCandidateDrive"
  ${If} $BestDataDrive == ""
    ${GetDrives} "FDD" "_CheckCandidateDrive"
  ${EndIf}

  ; On a fresh install, default $INSTDIR to the non-system drive (e.g. D:\ERP-OTTS)
  ${If} $IsUpgradeInstall == "0"
    ${If} $HasSecondaryDrive == "1"
      StrCpy $INSTDIR "$BestDataDrive\ERP-OTTS"
    ${Else}
      ; No secondary drive found — warn the merchant gently
      ${If} $LANGUAGE == ${LANG_ARABIC}
        MessageBox MB_OK|MB_ICONINFORMATION "لم يتم العثور على قرص ثانوي أو خارجي بمساحة كافية (500 ميغابايت على الأقل).$\r$\nسيتم اقتراح القرص الافتراضي، ويُنصح بتفعيل النسخ الاحتياطي الخارجي بانتظام داخل إعدادات ERP-OTTS."
      ${Else}
        MessageBox MB_OK|MB_ICONINFORMATION "Aucun disque secondaire ou externe avec suffisamment d'espace libre (500 Mo minimum) n'a ete detecte.$\r$\nL'emplacement par defaut sera propose. Il est recommande d'activer la sauvegarde externe dans les parametres ERP-OTTS."
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

; Hook placed after Directory page (top-level scope): register a custom verification step
Function _VerifyNonSystemDrive
  ${If} $HasSecondaryDrive == "1"
    StrCpy $ChosenDrive $INSTDIR 2
    ${If} $ChosenDrive == $SystemDrive
      ${If} $LANGUAGE == ${LANG_ARABIC}
        MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "تنبيه لحماية البيانات: لقد اخترت قرص النظام ($SystemDrive) للتثبيت.$\r$\nفي حال تعطل Windows أو إعادة تثبيته قد تضيع البيانات المحلية.$\r$\nهل تريد المتابعة على ($SystemDrive)؟ اختر «لا» للتحويل تلقائياً إلى ($BestDataDrive\ERP-OTTS)." IDYES _KeepSystemDrive
        StrCpy $INSTDIR "$BestDataDrive\ERP-OTTS"
        MessageBox MB_OK|MB_ICONINFORMATION "تم تغيير مسار التثبيت تلقائياً إلى القرص الثانوي:$\r$\n$INSTDIR"
      ${Else}
        MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Avertissement de protection des donnees : vous avez choisi le disque systeme ($SystemDrive).$\r$\nEn cas de panne ou de reinstallation de Windows, les donnees locales pourraient etre perdues.$\r$\nContinuer sur ($SystemDrive) ? Cliquez sur Non pour utiliser automatiquement ($BestDataDrive\ERP-OTTS)." IDYES _KeepSystemDrive
        StrCpy $INSTDIR "$BestDataDrive\ERP-OTTS"
        MessageBox MB_OK|MB_ICONINFORMATION "Le dossier d'installation a ete change vers le disque secondaire :$\r$\n$INSTDIR"
      ${EndIf}
      _KeepSystemDrive:
    ${EndIf}
  ${EndIf}
  ; Always skip rendering a blank custom page after verification
  Abort
FunctionEnd

!macro customPageAfterChangeDir
  Page custom _VerifyNonSystemDrive
!macroend

!macro customInstall
  ; If installed on a non-system drive and no legacy AppData DB exists, store SQLite on $INSTDIR\data
  StrCpy $ChosenDrive $INSTDIR 2
  ${If} $ChosenDrive != $SystemDrive
    ${IfNot} ${FileExists} "$APPDATA\erp-otts\database.sqlite"
      CreateDirectory "$INSTDIR\data"
      FileOpen $4 "$INSTDIR\data-location.txt" w
      FileWrite $4 "$INSTDIR\data"
      FileClose $4
    ${EndIf}
  ${EndIf}
!macroend

!endif ; !BUILD_UNINSTALLER

; Custom bilingual UI language strings (applied to Welcome/Finish where MUI2 reads them)
!macro customHeader
  ; Force clean OTTS Groupe brand palette on NSIS native MUI2 controls
  !ifndef MUI_BGCOLOR
    !define MUI_BGCOLOR "F7F5EF"
  !endif
  !ifndef MUI_TEXTCOLOR
    !define MUI_TEXTCOLOR "0F2A1D"
  !endif
  !ifndef MUI_HEADERIMAGE_BITMAP_NOSTRETCH
    !define MUI_HEADERIMAGE_BITMAP_NOSTRETCH
  !endif
  !ifndef MUI_WELCOMEFINISHPAGE_BITMAP_NOSTRETCH
    !define MUI_WELCOMEFINISHPAGE_BITMAP_NOSTRETCH
  !endif
  !ifndef MUI_UNWELCOMEFINISHPAGE_BITMAP_NOSTRETCH
    !define MUI_UNWELCOMEFINISHPAGE_BITMAP_NOSTRETCH
  !endif
!macroend
