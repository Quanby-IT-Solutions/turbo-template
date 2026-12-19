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

Future<void> _pump(WidgetTester tester, Widget screen) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [authStateProvider.overrideWith(_SignedOut.new)],
      child: MaterialApp(home: screen),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  // The show/hide control is an eye icon with no text, so without a tooltip
  // TalkBack and VoiceOver announce only "button".
  testWidgets('login password toggle is labelled and says what it will do', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await _pump(tester, const LoginScreen());

    expect(find.byTooltip('Show password'), findsOneWidget);
    await tester.tap(find.byTooltip('Show password'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Hide password'), findsOneWidget);

    semantics.dispose();
  });

  testWidgets('register password toggles are labelled', (tester) async {
    final semantics = tester.ensureSemantics();
    await _pump(tester, const RegisterScreen());

    expect(find.byTooltip('Show password'), findsOneWidget);
    expect(find.byTooltip('Show confirm password'), findsOneWidget);

    semantics.dispose();
  });
}
