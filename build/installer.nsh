; DeskSwitch additions to the installer.
;
; The lock screen service (service/DeskSwitchLockService.cs) is installed by the app, on the owner's word, never by
; this installer. When the app is really uninstalled (not the uninstall an update runs first), the service is asked to
; remove itself: it reads this flag within seconds and needs no administrator. Without the flag it still removes
; itself once it finds the app gone, only later. The flag is left only when the service is there.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    SetRegView 64
    ClearErrors
    ReadRegStr $0 HKLM "SOFTWARE\DeskSwitch\LockService" "Version"
    ${ifNot} ${Errors}
      WriteRegDWORD HKCU "Software\DeskSwitch\LockService" "Remove" 1
    ${endIf}
    SetRegView lastused
  ${endIf}
!macroend
