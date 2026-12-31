; hooks.nsh - Custom NSIS hooks for Ketharune installer
; Handles version detection (same/older/newer), localized prompts, and initial language selection

!include "LogicLib.nsh"
!include "WordFunc.nsh"

!macro NSIS_HOOK_PREINSTALL
  ; Read installed version across current-user and per-machine registry hives (64-bit then 32-bit view)
  StrCpy $0 ""
  SetRegView 64
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "DisplayVersion"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "DisplayVersion"
  ${EndIf}
  ${If} $0 == ""
    SetRegView 32
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "DisplayVersion"
    ${If} $0 == ""
      ReadRegStr $0 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "DisplayVersion"
    ${EndIf}
    SetRegView 64
  ${EndIf}

  ${If} $0 != ""
    ${VersionCompare} "$0" "${VERSION}" $1
    ; $1 = 0 (same version), $1 = 1 (installed is newer), $1 = 2 (installed is older)

    ${If} $1 == 0
      ; Same version already installed
      ${If} $LANGUAGE == 1049
        MessageBox MB_OK|MB_ICONINFORMATION "Приложение Ketharune ${VERSION} уже установлено на этом компьютере.$\r$\n$\r$\nНажмите «Хорошо» (ОК), чтобы закрыть установщик."
      ${ElseIf} $LANGUAGE == 1041
        MessageBox MB_OK|MB_ICONINFORMATION "Ketharune ${VERSION} はすでにこのコンピューターにインストールされています。$\r$\n$\r$\n「OK」を押してインストーラーを終了してください。"
      ${ElseIf} $LANGUAGE == 2052
        MessageBox MB_OK|MB_ICONINFORMATION "此电脑上已安装 Ketharune ${VERSION}。$\r$\n$\r$\n点击“确定”关闭安装程序。"
      ${ElseIf} $LANGUAGE == 1042
        MessageBox MB_OK|MB_ICONINFORMATION "Ketharune ${VERSION} 버전이 이미 이 컴퓨터에 설치되어 있습니다.$\r$\n$\r$\n확인을 눌러 설치 프로그램을 닫으세요."
      ${Else}
        MessageBox MB_OK|MB_ICONINFORMATION "Ketharune ${VERSION} is already installed on this computer.$\r$\n$\r$\nClick OK to close the installer."
      ${EndIf}
      Quit
    ${ElseIf} $1 == 2
      ; Older version installed -> offer to update
      ${If} $LANGUAGE == 1049
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONQUESTION "На компьютере найдена более старая версия Ketharune ($0).$\r$\n$\r$\nОбновить приложение до версии ${VERSION}?" IDNO`
          Abort
        ${EndIf}
      ${ElseIf} $LANGUAGE == 1041
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONQUESTION "古いバージョンの Ketharune ($0) が見つかりました。$\r$\n$\r$\nバージョン ${VERSION} にアップデートしますか？" IDNO`
          Abort
        ${EndIf}
      ${ElseIf} $LANGUAGE == 2052
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONQUESTION "检测到旧版本 Ketharune ($0)。$\r$\n$\r$\n是否更新到版本 ${VERSION}？" IDNO`
          Abort
        ${EndIf}
      ${ElseIf} $LANGUAGE == 1042
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONQUESTION "이전 버전의 Ketharune ($0)가 발견되었습니다.$\r$\n$\r$\n버전 ${VERSION}(으)로 업데이트하시겠습니까?" IDNO`
          Abort
        ${EndIf}
      ${Else}
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONQUESTION "An older version of Ketharune ($0) is installed.$\r$\n$\r$\nDo you want to update to version ${VERSION}?" IDNO`
          Abort
        ${EndIf}
      ${EndIf}
    ${Else}
      ; Newer version installed -> confirm downgrade
      ${If} $LANGUAGE == 1049
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONEXCLAMATION "На компьютере уже установлена более новая версия Ketharune ($0).$\r$\n$\r$\nВсё равно установить версию ${VERSION}?" IDNO`
          Abort
        ${EndIf}
      ${ElseIf} $LANGUAGE == 1041
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONEXCLAMATION "より新しいバージョンの Ketharune ($0) がすでにインストールされています。$\r$\n$\r$\nバージョン ${VERSION} をインストールしますか？" IDNO`
          Abort
        ${EndIf}
      ${ElseIf} $LANGUAGE == 2052
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONEXCLAMATION "此电脑已安装更新版本的 Ketharune ($0)。$\r$\n$\r$\n仍要安装版本 ${VERSION} 吗？" IDNO`
          Abort
        ${EndIf}
      ${ElseIf} $LANGUAGE == 1042
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONEXCLAMATION "더 최신 버전의 Ketharune ($0)가 이미 설치되어 있습니다.$\r$\n$\r$\n그래도 버전 ${VERSION}을(를) 설치하시겠습니까?" IDNO`
          Abort
        ${EndIf}
      ${Else}
        ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONEXCLAMATION "A newer version of Ketharune ($0) is already installed.$\r$\n$\r$\nDo you want to install version ${VERSION} anyway?" IDNO`
          Abort
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Map installer language ($LANGUAGE) to app language code
  ; 1033=en, 1049=ru, 1058=uk, 1059=be, 1067=hy, 1079=ka, 1048=ro, 1091/2115=uz
  ; 1034=es, 1036=fr, 1031=de, 2070/1046=pt, 1040=it, 1025=ar, 1057=id, 1055=tr, 1066=vi, 1041=ja, 2052=zh, 1042=ko
  ${If} $LANGUAGE == 1049
    StrCpy $0 "ru"
  ${ElseIf} $LANGUAGE == 1058
    StrCpy $0 "uk"
  ${ElseIf} $LANGUAGE == 1059
    StrCpy $0 "be"
  ${ElseIf} $LANGUAGE == 1067
    StrCpy $0 "hy"
  ${ElseIf} $LANGUAGE == 1079
    StrCpy $0 "ka"
  ${ElseIf} $LANGUAGE == 1048
    StrCpy $0 "ro"
  ${ElseIf} $LANGUAGE == 1091
  ${OrIf} $LANGUAGE == 2115
    StrCpy $0 "uz"
  ${ElseIf} $LANGUAGE == 1034
    StrCpy $0 "es"
  ${ElseIf} $LANGUAGE == 1036
    StrCpy $0 "fr"
  ${ElseIf} $LANGUAGE == 1031
    StrCpy $0 "de"
  ${ElseIf} $LANGUAGE == 2070
  ${OrIf} $LANGUAGE == 1046
    StrCpy $0 "pt"
  ${ElseIf} $LANGUAGE == 1040
    StrCpy $0 "it"
  ${ElseIf} $LANGUAGE == 1025
    StrCpy $0 "ar"
  ${ElseIf} $LANGUAGE == 1057
    StrCpy $0 "id"
  ${ElseIf} $LANGUAGE == 1055
    StrCpy $0 "tr"
  ${ElseIf} $LANGUAGE == 1066
    StrCpy $0 "vi"
  ${ElseIf} $LANGUAGE == 1041
    StrCpy $0 "ja"
  ${ElseIf} $LANGUAGE == 2052
    StrCpy $0 "zh"
  ${ElseIf} $LANGUAGE == 1042
    StrCpy $0 "ko"
  ${Else}
    StrCpy $0 "en"
  ${EndIf}

  ; Write initial language ONLY on fresh install so upgrades do not overwrite existing user preference
  CreateDirectory "$LOCALAPPDATA\Ketharune"
  ${IfNot} ${FileExists} "$LOCALAPPDATA\Ketharune\initial_language.txt"
    FileOpen $1 "$LOCALAPPDATA\Ketharune\initial_language.txt" w
    ${If} $1 != ""
      FileWrite $1 "$0"
      FileClose $1
    ${EndIf}
  ${EndIf}

  ; Also write beside executable as fallback / portable compatibility on fresh install
  ${IfNot} ${FileExists} "$INSTDIR\initial_language.txt"
    FileOpen $1 "$INSTDIR\initial_language.txt" w
    ${If} $1 != ""
      FileWrite $1 "$0"
      FileClose $1
    ${EndIf}
  ${EndIf}

  ; Guarantee full Windows Control Panel (Programs & Features) + Windows Settings metadata
  SetRegView 64
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "DisplayName" "Ketharune"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "Publisher" "Vestevi"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "DisplayIcon" "$INSTDIR\Ketharune.exe,0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "URLInfoAbout" "https://github.com/Vestevi/Ketharune"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ketharune" "NoRepair" 1

  ; Register App Paths so Windows Search & Win+R immediately find Ketharune.exe
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\Ketharune.exe" "" "$INSTDIR\Ketharune.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\Ketharune.exe" "Path" "$INSTDIR"

  ; Ensure top-level Start Menu shortcut exists for instant Windows Start Search indexing
  CreateShortCut "$SMPROGRAMS\Ketharune.lnk" "$INSTDIR\Ketharune.exe" "" "$INSTDIR\Ketharune.exe" 0 SW_SHOWNORMAL "" "Ketharune — Creative Writing Workshop"

  ; Notify Windows Shell / Search index immediately (SHCNE_ASSOCCHANGED = 0x08000000)
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  SetRegView 64
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\Ketharune.exe"
  Delete "$SMPROGRAMS\Ketharune.lnk"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
