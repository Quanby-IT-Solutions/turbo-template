import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Guards Android settings that only fail on a device or in Play Console.
void main() {
  String read(String p) => File(p).readAsStringSync();

  test('DataStore is pinned to a release with a 16 KB-aligned native lib', () {
    // DataStore 1.2.0 ships libdatastore_shared_counter.so with a RELRO
    // segment that ends 4 KB past a 16 KB boundary, so 16 KB-page Android
    // runs the whole app in compatibility mode and warns the user. 1.2.1
    // fixes the alignment. shared_preferences_android pulls DataStore in
    // transitively, so the app has to raise the floor itself.
    final gradle = read('android/app/build.gradle.kts');
    expect(
      gradle,
      contains(
        'implementation("androidx.datastore:datastore-core-android:1.2.1")',
      ),
    );
  });

  test('the launcher label is the product name, not the package name', () {
    // The notification permission prompt and the launcher both show this
    // label. The Flutter default is the Dart package name, "mobile".
    final manifest = read('android/app/src/main/AndroidManifest.xml');
    expect(manifest, contains('android:label="Turbo Template"'));
    expect(manifest, isNot(contains('android:label="mobile"')));
  });
}
