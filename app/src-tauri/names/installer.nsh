; Shows the application as "Eä the World Builder" on Windows, while its folder and its
; entry in the registry keep the name of the first versions (see README.md here).

!define SHOWNNAME "Eä the World Builder"

; Gives the shortcut in `folder` the name that is shown, if it is ours.
!macro RenameShortcut folder
  !insertmacro IsShortcutTarget "${folder}\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "${folder}\${SHOWNNAME}.lnk"
    Rename "${folder}\${PRODUCTNAME}.lnk" "${folder}\${SHOWNNAME}.lnk"
    ; Otherwise the desktop can go on showing the earlier name (SHCNE_RENAMEITEM, SHCNF_PATHW).
    System::Call 'shell32::SHChangeNotify(i 1, i 0x1005, w "${folder}\${PRODUCTNAME}.lnk", w "${folder}\${SHOWNNAME}.lnk")'
  ${EndIf}
!macroend

!macro DeleteShortcut folder
  !insertmacro IsShortcutTarget "${folder}\${SHOWNNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    !insertmacro UnpinShortcut "${folder}\${SHOWNNAME}.lnk"
    Delete "${folder}\${SHOWNNAME}.lnk"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${SHOWNNAME}"
  !insertmacro RenameShortcut "$SMPROGRAMS"
  !insertmacro RenameShortcut "$DESKTOP"
  ; Otherwise Windows can go on showing the icon of the earlier version (SHCNE_ASSOCCHANGED).
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    !insertmacro DeleteShortcut "$SMPROGRAMS"
    !insertmacro DeleteShortcut "$DESKTOP"
  ${EndIf}
!macroend

; This one stands outside of every section, after the name was set. The last page can
; still make the shortcut on the desktop, later than the hook above.
!macro NSIS_HOOK_PREFINISHPAGE
  !pragma warning push
  !pragma warning disable 6029 ; the name is set for the second time
  Name "${SHOWNNAME}"
  !pragma warning pop

  !undef MUI_FINISHPAGE_SHOWREADME_FUNCTION
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateRenamedDesktopShortcut
  Function CreateRenamedDesktopShortcut
    Call CreateOrUpdateDesktopShortcut
    !insertmacro RenameShortcut "$DESKTOP"
  FunctionEnd
!macroend
