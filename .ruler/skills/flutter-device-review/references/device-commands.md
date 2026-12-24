# Device commands

Run from the repository root. `<id>` comes from `flutter devices`, `adb devices` or `xcrun simctl list devices booted`. Options change between versions, so check `--help` first. Put changed settings back afterwards.

## Start

```bash
mkdir -p .artifacts/mobile
flutter emulators --launch <emulator id>
cd apps/mobile && flutter run -d <id>
```

An Android emulator reaches the host's API at `10.0.2.2`, not `localhost`. See `apps/mobile/README.md` for the defines.

## Android

```bash
adb -s <id> exec-out screencap -p > .artifacts/mobile/<name>.png
adb -s <id> shell screenrecord --time-limit 20 /sdcard/<name>.mp4
adb -s <id> pull /sdcard/<name>.mp4 .artifacts/mobile/ && adb -s <id> shell rm /sdcard/<name>.mp4

adb -s <id> shell settings put system font_scale 2.0          # back: 1.0
adb -s <id> shell cmd uimode night yes                        # back: no
adb -s <id> shell settings put global transition_animation_scale 0   # reduced motion; back: 1
```

## iOS simulator

```bash
xcrun simctl io <id> screenshot .artifacts/mobile/<name>.png
xcrun simctl io <id> recordVideo .artifacts/mobile/<name>.mov        # stop with Ctrl-C

xcrun simctl ui <id> appearance dark                          # back: light
xcrun simctl ui <id> content_size accessibility-extra-large   # back: large
xcrun simctl ui <id> increase_contrast enabled                # back: disabled
```

Reduce Motion has no `simctl` command: use Settings, Accessibility, Motion in the simulator. VoiceOver needs a real device. On a Mac, the Accessibility Inspector shows labels and traits, which is not the same as using VoiceOver.
