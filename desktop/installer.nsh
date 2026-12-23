; The template keeps a copy of the installer for an updater. The app has none, so the copy
; goes again, together with the one that 1.0 left there.
!macro customInstall
  ${if} $installMode == "all"
    SetShellVarContext current
  ${endif}
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  ${StdUtils.GetParentPath} $R5 "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$R5"
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}
!macroend
