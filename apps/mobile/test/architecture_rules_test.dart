// Mobile rules from `.ruler/mobile-rules.md` that the analyzer cannot express
// as a built-in lint. They are checked here, structurally, over `lib/`, so
// they fail `flutter test` (and CI) instead of waiting for a reviewer.
//
// Rules with a lint live in `analysis_options.yaml`; Riverpod's own rules run
// through `riverpod_lint` (`dart run custom_lint`).
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Packages this app does not use, and what to use instead.
const bannedPackages = <String, String>{
  'http': 'the shared Dio client (dioProvider)',
  'provider': 'Riverpod',
  'flutter_bloc': 'Riverpod',
  'bloc': 'Riverpod',
  'get': 'Riverpod and go_router',
};

final _import = RegExp(
  r'''^\s*(?:import|export)\s+['"]package:([a-z0-9_]+)/''',
  multiLine: true,
);

/// `package:<name>/` imports in [source] that are banned, with the reason.
List<String> bannedImports(String source) {
  return [
    for (final match in _import.allMatches(source))
      if (bannedPackages.containsKey(match.group(1)))
        '${match.group(1)} (use ${bannedPackages[match.group(1)]})',
  ];
}

/// A file under a `screens/` folder must be named `*_screen.dart`.
bool screenFileNameOk(String path) {
  final parts = path.split('/');
  final inScreens = parts.length > 1 && parts[parts.length - 2] == 'screens';
  return !inScreens || parts.last.endsWith('_screen.dart');
}

List<File> _libDartFiles() => Directory('lib')
    .listSync(recursive: true)
    .whereType<File>()
    .where((file) => file.path.endsWith('.dart'))
    .toList();

void main() {
  group('bannedImports', () {
    test('flags http, provider and bloc imports with the alternative', () {
      expect(bannedImports("import 'package:http/http.dart' as http;"), [
        'http (use the shared Dio client (dioProvider))',
      ]);
      expect(bannedImports('import "package:provider/provider.dart";'), [
        'provider (use Riverpod)',
      ]);
      expect(
        bannedImports("export 'package:flutter_bloc/flutter_bloc.dart';"),
        ['flutter_bloc (use Riverpod)'],
      );
    });

    test('allows Dio, Riverpod and look-alike package names', () {
      expect(bannedImports("import 'package:dio/dio.dart';"), isEmpty);
      expect(
        bannedImports(
          "import 'package:flutter_riverpod/flutter_riverpod.dart';",
        ),
        isEmpty,
      );
      expect(bannedImports("import 'package:http_parser/x.dart';"), isEmpty);
      expect(bannedImports("// import 'package:http/http.dart';"), isEmpty);
    });
  });

  group('screenFileNameOk', () {
    test('requires *_screen.dart under screens/', () {
      expect(
        screenFileNameOk('lib/features/a/presentation/screens/a_screen.dart'),
        isTrue,
      );
      expect(
        screenFileNameOk('lib/features/a/presentation/screens/a_page.dart'),
        isFalse,
      );
      expect(
        screenFileNameOk('lib/features/a/presentation/widgets/a_card.dart'),
        isTrue,
      );
    });
  });

  group('lib/ follows the mobile rules', () {
    final files = _libDartFiles();

    test('the scan finds the app sources', () {
      expect(files.length, greaterThan(20));
    });

    test('no banned package is imported', () {
      final offenders = [
        for (final file in files)
          for (final hit in bannedImports(file.readAsStringSync()))
            '${file.path}: $hit',
      ];
      expect(offenders, isEmpty);
    });

    test('every screen file is named *_screen.dart', () {
      final offenders = [
        for (final file in files)
          if (!screenFileNameOk(file.path.replaceAll(r'\', '/'))) file.path,
      ];
      expect(offenders, isEmpty);
    });
  });
}
