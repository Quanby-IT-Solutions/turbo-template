// Mobile rules from `.ruler/mobile-rules.md` that the analyzer cannot express
// as a built-in lint. They are checked here, structurally, over `lib/`, so
// they fail `flutter test` (and CI) instead of waiting for a reviewer.
//
// Rules with a lint live in `analysis_options.yaml`.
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

/// An `import` / `export` directive, up to its `;`, including conditional
/// URIs (`import 'a.dart' if (dart.library.io) 'package:http/io_client.dart';`).
final _directive = RegExp(
  r'''^\s*(?:import|export)\b[^;]*;''',
  multiLine: true,
);
final _packageUri = RegExp(r'''['"]package:([a-z0-9_]+)/''');

/// `package:<name>/` imports in [source] that are banned, with the reason.
List<String> bannedImports(String source) {
  return [
    for (final directive in _directive.allMatches(source))
      for (final uri in _packageUri.allMatches(directive.group(0)!))
        if (bannedPackages.containsKey(uri.group(1)))
          '${uri.group(1)} (use ${bannedPackages[uri.group(1)]})',
  ];
}

/// Banned packages declared as direct dependencies in a pubspec.
List<String> bannedDependencies(String pubspec) {
  final declared = RegExp(r'^  ([a-z0-9_]+):', multiLine: true);
  return [
    for (final match in declared.allMatches(pubspec))
      if (bannedPackages.containsKey(match.group(1))) match.group(1)!,
  ];
}

/// A file anywhere under a `screens/` folder must be named `*_screen.dart`.
bool screenFileNameOk(String path) {
  final parts = path.replaceAll(r'\', '/').split('/');
  final inScreens = parts.sublist(0, parts.length - 1).contains('screens');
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

    test('flags a banned package behind a conditional import', () {
      for (final directive in [
        "import 'stub.dart'\n    if (dart.library.io) 'package:http/io_client.dart';",
        "import 'package:dio/dio.dart'\n    if (dart.library.io) 'package:http/io_client.dart';",
      ]) {
        expect(bannedImports(directive), [
          'http (use the shared Dio client (dioProvider))',
        ]);
      }
    });
  });

  group('bannedDependencies', () {
    test('flags banned packages declared directly, not look-alikes', () {
      const pubspec =
          'dependencies:\n  dio: ^5.7.0\n  http: ^1.2.0\n'
          'dev_dependencies:\n  get_it: ^8.0.0\n  provider: ^6.1.0\n';
      expect(bannedDependencies(pubspec), ['http', 'provider']);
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
      expect(
        screenFileNameOk(
          'lib/features/a/presentation/screens/auth/a_page.dart',
        ),
        isFalse,
      );
      expect(
        screenFileNameOk(r'lib\features\a\presentation\screens\a_page.dart'),
        isFalse,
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

    test('pubspec.yaml declares no banned package', () {
      expect(
        bannedDependencies(File('pubspec.yaml').readAsStringSync()),
        isEmpty,
      );
    });

    test('every screen file is named *_screen.dart', () {
      final offenders = [
        for (final file in files)
          if (!screenFileNameOk(file.path)) file.path,
      ];
      expect(offenders, isEmpty);
    });
  });
}
