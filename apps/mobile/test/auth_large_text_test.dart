import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/auth/data/models/session_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/auth/presentation/screens/register_screen.dart';

/// Signed out, with no network or storage behind it.
class _SignedOut extends AuthState {
  @override
  Future<SessionModel?> build() async => null;
}

/// A Pixel 8 Pro (1344x2992 at 3x) with the system font size at its maximum.
Future<void> _pumpAtMaxFontScale(WidgetTester tester, Widget screen) async {
  tester.view.physicalSize = const Size(1344, 2992);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);

  await tester.pumpWidget(
    ProviderScope(
      overrides: [authStateProvider.overrideWith(_SignedOut.new)],
      child: MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(
            size: Size(448, 997.33),
            textScaler: TextScaler.linear(2),
          ),
          child: screen,
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('login lays out without overflow at 2x text', (tester) async {
    await _pumpAtMaxFontScale(tester, const LoginScreen());
    expect(tester.takeException(), isNull);
    expect(find.text('Sign Up'), findsOneWidget);
  });

  testWidgets('register lays out without overflow at 2x text', (tester) async {
    await _pumpAtMaxFontScale(tester, const RegisterScreen());
    expect(tester.takeException(), isNull);
  });
}
