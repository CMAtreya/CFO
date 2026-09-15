; ═══════════════════════════════════════════════════════════════════════════════
; MyCFO — Custom NSIS Installer Script
; Enforces non-C drive installation to protect user financial databases
; ═══════════════════════════════════════════════════════════════════════════════

!macro customInit
  ; If secondary drives exist (D:\, E:\, F:\), suggest them by default over C:\
  ${If} ${FileExists} "D:\"
    StrCpy $INSTDIR "D:\MyCFO"
  ${ElseIf} ${FileExists} "E:\"
    StrCpy $INSTDIR "E:\MyCFO"
  ${ElseIf} ${FileExists} "F:\"
    StrCpy $INSTDIR "F:\MyCFO"
  ${EndIf}
!macroend

!macro customCheckInstallDirectory
  ; Extract drive prefix (e.g., "C:" or "D:")
  StrCpy $0 $INSTDIR 2
  ${If} $0 == "C:"
  ${OrIf} $0 == "c:"
    MessageBox MB_ICONEXCLAMATION|MB_OK "⚠️ C:\ Drive Installation Blocked$\r$\n$\r$\nTo protect your financial databases from Windows OS reinstalls and system resets, MyCFO cannot be installed on the C:\ drive.$\r$\n$\r$\nPlease click 'Browse' and select an alternate drive (e.g. D:\MyCFO, E:\MyCFO, or an external drive)."
    Abort
  ${EndIf}
!macroend
