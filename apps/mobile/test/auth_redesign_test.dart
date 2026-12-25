import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/flex_theme_config.dart';
import 'package:mobile/features/auth/data/auth_repository.dart';
import 'package:mobile/features/auth/data/models/session_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/auth/presentation/screens/register_screen.dart';

/// Refuses every attempt, as the server does for a wrong password.
class _Refusing extends AuthState {
  @override
  Future<SessionModel?> build() async => null;

  @override
  Future<void> signIn({required String email, required String password}) async {
    final request = RequestOptions(path: 'http://internal.corp:8443');
    state = AsyncError(
      DioException(
        requestOptions: request,
        type: DioExceptionType.badResponse,
        response: Response(requestOptions: request, statusCode: 401),
      ),
      StackTrace.empty,
    );
  }
}

/// Creates the account, but the server wants the email verified first.
class _NeedsVerification extends AuthState {
  @override
  Future<SessionModel?> build() async => null;

  @override
  Future<void> signUp({
    required String email,
    required String password,
    required String name,
  }) async {
    state = const AsyncError(EmailVerificationRequired(), StackTrace.empty);
  }
}

/// The real letters: the test font is much wider and ignores the width axis.
Future<void> _loadDisplayFont() async {
  final loader = FontLoader('Anybody')
    ..addFont(rootBundle.load('assets/fonts/Anybody-Variable.ttf'));
  await loader.load();
}

void main() {
  setUpAll(_loadDisplayFont);

  Future<void> pump(
    WidgetTester tester,
    Widget screen, {
    Size size = const Size(390, 844),
    double textScale = 1,
    double keyboard = 0,
    AuthState Function() auth = _Refusing.new,
  }) async {
    tester.view
      ..physicalSize = size
      ..devicePixelRatio = 1
      ..viewInsets = FakeViewPadding(bottom: keyboard);
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authStateProvider.overrideWith(auth)],
        child: MaterialApp(
          theme: FlexThemeConfig.light(AppColorScheme.blue),
          home: screen,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('a refused sign-in explains itself above the button', (
    tester,
  ) async {
    await pump(tester, const LoginScreen());
    await tester.enterText(find.byType(TextField).first, 'mara@example.test');
    await tester.enterText(find.byType(TextField).last, 'wrong-password');
    await tester.tap(find.text('Sign In'));
    await tester.pumpAndSettle();

    final message = find.text('Incorrect email or password.');
    expect(find.text('Sign In Failed'), findsOneWidget);
    expect(message, findsOneWidget);
    expect(
      tester.getBottomLeft(message).dy,
      lessThan(tester.getTopLeft(find.text('Sign In')).dy),
    );
    // What was typed is still there to correct.
    expect(find.text('mara@example.test'), findsOneWidget);
  });

  testWidgets('an account waiting for verification is not a failure', (
    tester,
  ) async {
    await pump(tester, const RegisterScreen(), auth: _NeedsVerification.new);
    for (final (index, value) in const [
      'Ira',
      'ira@example.test',
      'long-enough',
      'long-enough',
    ].indexed) {
      await tester.enterText(find.byType(TextField).at(index), value);
    }
    await tester.tap(find.text('Sign Up'));
    await tester.pumpAndSettle();
    expect(find.text('Sign Up Failed'), findsNothing);
    expect(find.text('Check Your Email'), findsOneWidget);
    expect(
      find.textContaining('ira@example.test', findRichText: true),
      findsOneWidget,
    );
    expect(find.text('Go to Sign In'), findsOneWidget);
  });

  testWidgets('an error goes away once its field is corrected', (tester) async {
    await pump(tester, const RegisterScreen());
    await tester.tap(find.text('Sign Up'));
    await tester.pumpAndSettle();
    expect(find.text('Name is required'), findsOneWidget);
    expect(find.text('Email is required'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'Ira');
    await tester.pumpAndSettle();
    expect(find.text('Name is required'), findsNothing);
    // The others wait for their turn.
    expect(find.text('Email is required'), findsOneWidget);
  });

  testWidgets('Next goes from field to field, past the eye button', (
    tester,
  ) async {
    await pump(tester, const RegisterScreen());
    await tester.tap(find.byType(TextField).at(2));
    await tester.pump();
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pump();
    final confirm = tester.widget<EditableText>(find.byType(EditableText).last);
    expect(confirm.focusNode.hasFocus, isTrue);
  });

  for (final (size, scale, keyboard) in const [
    (Size(320, 568), 1.0, 216.0),
    (Size(320, 568), 2.0, 0.0),
    (Size(844, 390), 1.0, 209.0),
    (Size(844, 390), 2.0, 209.0),
    (Size(1194, 834), 1.0, 0.0),
    (Size(1194, 834), 2.0, 400.0),
  ]) {
    for (final (name, screen) in const [
      ('login', LoginScreen()),
      ('register', RegisterScreen()),
    ]) {
      testWidgets('$name fits ${size.width}x${size.height} at ${scale}x '
          'with a $keyboard keyboard', (tester) async {
        final semantics = tester.ensureSemantics();
        await pump(
          tester,
          screen,
          size: size,
          textScale: scale,
          keyboard: keyboard,
        );
        expect(tester.takeException(), isNull);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        semantics.dispose();
      });
    }
  }
}
