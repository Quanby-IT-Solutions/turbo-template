import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/constants/sentry_constants.dart';

void main() {
  test('Sentry groups events by the pubspec version and build number', () {
    final pubspec = File('pubspec.yaml').readAsStringSync();
    final version = RegExp(
      r'''^version:\s*['"]?([^'"\s#]+)''',
      multiLine: true,
    ).firstMatch(pubspec)?.group(1);
    expect(version, isNotNull, reason: 'Expected a top-level pubspec version');
    expect(SentryConstants.release, 'mobile@$version');
  });
}
