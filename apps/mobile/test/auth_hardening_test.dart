import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/auth/presentation/utils/auth_error_message.dart';
import 'package:mobile/features/auth/presentation/utils/auth_validation.dart';

/// Release hardening.
void main() {
  group('error messages never leak infrastructure', () {
    const host =
        'http://internal-api.corp.local:8443/api/v1/auth/sign-in/email';

    DioException dio(DioExceptionType type, {int? status}) => DioException(
      requestOptions: RequestOptions(path: host),
      type: type,
      message: 'Connection refused to $host',
      response: status == null
          ? null
          : Response(
              requestOptions: RequestOptions(path: host),
              statusCode: status,
            ),
    );

    test('a connection failure names no host or port', () {
      final message = authErrorMessage(dio(DioExceptionType.connectionError));
      expect(message, isNot(contains('internal-api')));
      expect(message, isNot(contains('8443')));
      expect(message, isNot(contains('http')));
    });

    test('an arbitrary exception never reaches the user verbatim', () {
      final message = authErrorMessage(
        StateError('secret internal detail 0xDEADBEEF'),
      );
      expect(message, isNot(contains('0xDEADBEEF')));
      expect(message, isNot(contains('secret internal detail')));
    });

    test('401 and 403 are indistinguishable', () {
      // A distinct message per case is an account-enumeration oracle, the same
      // reasoning as the reset path.
      expect(
        authErrorMessage(dio(DioExceptionType.badResponse, status: 401)),
        authErrorMessage(dio(DioExceptionType.badResponse, status: 403)),
      );
    });

    test('a code the user can act on beats the status', () {
      DioException refused(int status, String code) => DioException(
        requestOptions: RequestOptions(path: host),
        type: DioExceptionType.badResponse,
        response: Response(
          requestOptions: RequestOptions(path: host),
          statusCode: status,
          data: <String, dynamic>{'code': code, 'message': 'raw server text'},
        ),
      );

      expect(
        authErrorMessage(refused(403, 'EMAIL_NOT_VERIFIED')),
        startsWith('Verify your email first.'),
      );
      expect(
        authErrorMessage(refused(422, 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL')),
        'That email is already registered.',
      );
      expect(
        authErrorMessage(refused(403, 'INVALID_ORIGIN')),
        contains("isn't allowed to connect"),
      );
      // Anything else falls back to the status, and never to the server's text.
      expect(
        authErrorMessage(refused(401, 'INVALID_EMAIL_OR_PASSWORD')),
        'Incorrect email or password.',
      );
      expect(
        authErrorMessage(refused(422, 'SOMETHING_NEW')),
        'Please check the details you entered.',
      );
    });

    test('every mapped message is a fixed, human sentence', () {
      for (final type in DioExceptionType.values) {
        final message = authErrorMessage(dio(type));
        expect(message, isNotEmpty);
        expect(message, isNot(contains('Exception')));
        expect(message, isNot(contains('DioException')));
        expect(
          message.endsWith('.'),
          isTrue,
          reason: '"$message" should read as a sentence',
        );
      }
    });

    test('rate limiting is distinguishable, since the user can act on it', () {
      expect(
        authErrorMessage(dio(DioExceptionType.badResponse, status: 429)),
        contains('Too many'),
      );
    });
  });

  group('inline password validation', () {
    test('rejects a 7-character password', () {
      expect(AuthValidation.password('1234567'), isNotNull);
    });

    test('accepts 8 characters', () {
      expect(AuthValidation.password('12345678'), isNull);
    });

    test('requires a value', () {
      expect(AuthValidation.password(''), isNotNull);
      expect(AuthValidation.password(null), isNotNull);
    });
  });

  group('release hardening', () {
    String read(String p) => File(p).readAsStringSync();

    test('manifest drops the unused permissions and denies backup', () {
      final manifest = read('android/app/src/main/AndroidManifest.xml');
      expect(manifest, isNot(contains('SCHEDULE_EXACT_ALARM')));
      expect(manifest, isNot(contains('RECEIVE_BOOT_COMPLETED')));
      expect(manifest, contains('android:allowBackup="false"'));
    });

    test(
      'release is not signed with debug keys, and the id is not the sample',
      () {
        final gradle = read('android/app/build.gradle.kts');
        expect(
          gradle,
          isNot(
            matches(
              RegExp(r"""(namespace|applicationId) = "com.example.mobile"""),
            ),
          ),
        );
        expect(gradle, isNot(contains('signingConfigs.getByName("debug")')));
        expect(gradle, contains('signingConfigs.getByName("release")'));
        // Fails the build rather than emitting an unsigned release.
        expect(gradle, contains('Release signing is not configured'));
      },
    );

    test('MainActivity lives in the Gradle namespace', () {
      // The manifest names the activity `.MainActivity`, which Android resolves
      // against `namespace`. When the namespace moved and the Kotlin file did
      // not, every launch crashed with ClassNotFoundException.
      final namespace = RegExp(
        r'namespace = "([^"]+)"',
      ).firstMatch(read('android/app/build.gradle.kts'))!.group(1)!;
      final activity = File(
        'android/app/src/main/kotlin/${namespace.replaceAll('.', '/')}/MainActivity.kt',
      );
      expect(
        activity.existsSync(),
        isTrue,
        reason: 'expected ${activity.path}',
      );
      expect(activity.readAsStringSync(), startsWith('package $namespace\n'));
    });

    test('the application-id warning is recorded where it is set', () {
      expect(
        read('android/app/build.gradle.kts'),
        contains('CANNOT be changed'),
      );
    });

    test(
      'keystore material is gitignored and only an example is committed',
      () {
        expect(read('.gitignore'), contains('key.properties'));
        expect(File('android/key.properties.example').existsSync(), isTrue);
        expect(File('android/key.properties').existsSync(), isFalse);
      },
    );
  });
}
