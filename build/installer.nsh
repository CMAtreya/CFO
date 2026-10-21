; MyCFO Custom NSIS Installer Script
; Suggests secondary drives by default if available

!macro customInit
  ; Check if secondary drives exist
  ${If} ${FileExists} "D:\"
    StrCpy $INSTDIR "D:\MyCFO"
  ${ElseIf} ${FileExists} "E:\"
    StrCpy $INSTDIR "E:\MyCFO"
  ${ElseIf} ${FileExists} "F:\"
    StrCpy $INSTDIR "F:\MyCFO"
  ${EndIf}
!macroend

!macro customCheckInstallDirectory
  ; Extract drive prefix
  StrCpy $0 $INSTDIR 2
  ${If} $0 == "C:"
  ${OrIf} $0 == "c:"
    MessageBox MB_ICONEXCLAMATION|MB_OK "⚠️ C: Drive Installation Notice$\r$\n$\r$\nTo protect your financial databases from Windows OS reinstalls and system resets, it is recommended to install MyCFO on a non-C drive (e.g. D:\MyCFO, E:\MyCFO, or an external drive).$\r$\n$\r$\nYou may click 'Browse' to choose another folder or continue."
  ${EndIf}
!macroend
