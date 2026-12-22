import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/constants/posthog_constants.dart';

/// PostHog stays off unless a build asks for it with both defines.
///
/// `flutter test` passes no `--dart-define`, so [PosthogConstants.isEnabled]
/// is the default-off case; the "both required" rule is checked through
/// [PosthogConstants.resolveEnabled], which [PosthogConstants.isEnabled]
/// delegates to.
void main() {
  test('neither native SDK starts before Dart checks the build flags', () {
    String xml(String path) => File(
      path,
    ).readAsStringSync().replaceAll(RegExp('<!--.*?-->', dotAll: true), '');

    final android = xml('android/app/src/main/AndroidManifest.xml');
    final entries = RegExp(r'<meta-data\b[^>]*>').allMatches(android);
    final autoInit = entries
        .map((match) => match.group(0)!)
        .where(
          (tag) => tag.contains('android:name="com.posthog.posthog.AUTO_INIT"'),
        );
    expect(autoInit, hasLength(1));
    expect(autoInit.single, contains('android:value="false"'));
    final ios = xml('ios/Runner/Info.plist');
    final keys = RegExp(
      r'<key>com\.posthog\.posthog\.AUTO_INIT</key>',
    ).allMatches(ios);
    expect(keys, hasLength(1));
    expect(
      RegExp(r'\s*<false\s*/>').matchAsPrefix(ios, keys.single.end),
      isNotNull,
    );
  });

  test('isEnabled is false without defines', () {
    expect(PosthogConstants.isEnabled, isFalse);
  });

  test('isEnabled needs both defines', () {
    expect(PosthogConstants.resolveEnabled(flag: true, token: ''), isFalse);
    expect(
      PosthogConstants.resolveEnabled(flag: false, token: 'phc_x'),
      isFalse,
    );
    expect(PosthogConstants.resolveEnabled(flag: true, token: 'phc_x'), isTrue);
  });

  test('host defaults to the US cloud', () {
    expect(PosthogConstants.host, 'https://us.i.posthog.com');
  });
}
