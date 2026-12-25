import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// The name under the icon and in system prompts, on both platforms.
void main() {
  test('iOS and Android show the same app name', () {
    final plist = File('ios/Runner/Info.plist').readAsStringSync();
    final manifest = File(
      'android/app/src/main/AndroidManifest.xml',
    ).readAsStringSync();
    final ios = RegExp(
      r'<key>CFBundleDisplayName</key>\s*<string>([^<]+)</string>',
    ).firstMatch(plist)!.group(1);
    final android = RegExp(
      r'android:label="([^"]+)"',
    ).firstMatch(manifest)!.group(1);
    expect(ios, android);
  });
}
