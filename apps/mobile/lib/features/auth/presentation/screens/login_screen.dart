import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/features/auth/presentation/utils/auth_error_message.dart';
import 'package:mobile/features/auth/presentation/utils/auth_validation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_scaffold.dart';
import 'package:mobile/shared/widgets/app_text_field.dart';
import 'package:mobile/shared/widgets/app_toast.dart';
import 'package:mobile/shared/widgets/app_button.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;

  /// Once a submit was stopped, errors clear as each field is corrected.
  bool _liveValidation = false;

  /// Why the last attempt failed. Cleared by the next one.
  String? _failure;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _handleSignIn() async {
    if (!_formKey.currentState!.validate()) {
      unawaited(HapticFeedback.heavyImpact());
      setState(() => _liveValidation = true);
      return;
    }

    if (_failure != null) setState(() => _failure = null);

    await ref
        .read(authStateProvider.notifier)
        .signIn(
          email: _emailController.text.trim(),
          password: _passwordController.text,
        );

    if (!mounted) return;

    final authState = ref.read(authStateProvider);
    if (authState.hasError) {
      if (!context.mounted) return;

      // Show a fixed, mapped string. Never `toString()`, and never
      // the server's own text — `error.message` embeds the host and port it
      // tried to reach, which then lands in a user's screenshot.
      unawaited(HapticFeedback.heavyImpact());
      setState(() => _failure = authErrorMessage(authState.error));
    } else if (authState.hasValue && authState.value != null) {
      AppToast.success('Welcome back!', 'You have signed in successfully.');
    }
  }

  /// How much of the form is filled in, for the track behind the title.
  double get _progress =>
      ((_emailController.text.contains('@') ? 1 : 0) +
          (_passwordController.text.length >= AuthValidation.passwordMinLength
              ? 1
              : 0)) /
      2;

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authStateProvider);
    final isLoading = authState.isLoading;
    final theme = Theme.of(context);

    return ListenableBuilder(
      listenable: Listenable.merge([_emailController, _passwordController]),
      builder: (context, form) => AuthScaffold(
        title: 'Welcome Back',
        subtitle: 'Sign in to continue',
        progress: _progress,
        isBusy: isLoading,
        child: form!,
      ),
      child: Form(
        key: _formKey,
        autovalidateMode: _liveValidation
            ? AutovalidateMode.onUserInteraction
            : AutovalidateMode.disabled,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AppTextField(
              controller: _emailController,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.email],
              labelText: 'Email',
              prefixIcon: const Icon(Icons.email_outlined),
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'Email is required';
                }
                if (!value.contains('@')) {
                  return 'Enter a valid email';
                }
                return null;
              },
            ),
            const SizedBox(height: AppSpacing.s12),
            AppTextField(
              controller: _passwordController,
              obscureText: _obscurePassword,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.password],
              labelText: 'Password',
              prefixIcon: const Icon(Icons.lock_outlined),
              suffixIcon: IconButton(
                // Icon-only, so the tooltip is also its spoken label.
                tooltip: _obscurePassword ? 'Show password' : 'Hide password',
                icon: Icon(
                  _obscurePassword ? Icons.visibility_off : Icons.visibility,
                ),
                onPressed: () {
                  setState(() {
                    _obscurePassword = !_obscurePassword;
                  });
                },
              ),
              validator: (value) {
                if (value == null || value.isEmpty) {
                  return 'Password is required';
                }
                if (value.length < AuthValidation.passwordMinLength) {
                  return AuthValidation.password(value);
                }
                return null;
              },
              onFieldSubmitted: (_) => _handleSignIn(),
            ),
            AuthError(title: 'Sign In Failed', message: _failure),
            const SizedBox(height: AppSpacing.s24),
            AppButton(
              onPressed: isLoading ? null : _handleSignIn,
              isLoading: isLoading,
              child: const Text('Sign In'),
            ),
            const SizedBox(height: AppSpacing.s16),
            // Wraps instead of overflowing at large system font sizes.
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  "Don't have an account?",
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                AppTextButton(
                  onPressed: () => context.push(AppRoutes.register),
                  child: const Text('Sign Up'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
