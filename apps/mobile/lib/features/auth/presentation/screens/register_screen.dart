import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/features/auth/presentation/utils/auth_error_message.dart';
import 'package:mobile/features/auth/presentation/utils/auth_validation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/features/auth/data/auth_repository.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_scaffold.dart';
import 'package:mobile/shared/widgets/app_text_field.dart';
import 'package:mobile/shared/widgets/app_toast.dart';
import 'package:mobile/shared/widgets/app_button.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();
  bool _obscurePassword = true;

  /// Once a submit was stopped, errors clear as each field is corrected.
  bool _liveValidation = false;

  /// The address that has to be verified, once the account exists.
  String? _verifyEmail;

  /// Why the last attempt failed. Cleared by the next one.
  String? _failure;
  bool _obscureConfirmPassword = true;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  Future<void> _handleSignUp() async {
    if (!_formKey.currentState!.validate()) {
      unawaited(HapticFeedback.heavyImpact());
      setState(() => _liveValidation = true);
      return;
    }

    if (_failure != null) setState(() => _failure = null);

    await ref
        .read(authStateProvider.notifier)
        .signUp(
          email: _emailController.text.trim(),
          password: _passwordController.text,
          name: _nameController.text.trim(),
        );

    if (!mounted) return;

    final authState = ref.read(authStateProvider);
    if (authState.error is EmailVerificationRequired) {
      // Created, but there is no session until the link in the email is opened.
      unawaited(HapticFeedback.lightImpact());
      setState(() => _verifyEmail = _emailController.text.trim());
    } else if (authState.hasError) {
      if (!context.mounted) return;
      unawaited(HapticFeedback.heavyImpact());
      setState(() => _failure = authErrorMessage(authState.error));
    } else if (authState.hasValue && authState.value != null) {
      // Sign up succeeded – go_router redirect will handle navigation.
      AppToast.success(
        'Account Created!',
        'Welcome aboard — your account is ready.',
      );
    }
  }

  /// How much of the form is filled in, for the track behind the title.
  double get _progress {
    final password = _passwordController.text;
    final longEnough = password.length >= AuthValidation.passwordMinLength;
    final done = [
      _nameController.text.trim().isNotEmpty,
      _emailController.text.contains('@'),
      longEnough,
      longEnough && _confirmPasswordController.text == password,
    ];
    return done.where((field) => field).length / done.length;
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authStateProvider);
    final isLoading = authState.isLoading;
    final theme = Theme.of(context);

    if (_verifyEmail case final email?) {
      return AuthScaffold(
        title: 'Check Your Email',
        subtitle: 'One step left',
        progress: 1,
        isBusy: false,
        showBack: true,
        child: _VerifyEmail(email: email),
      );
    }

    return ListenableBuilder(
      listenable: Listenable.merge([
        _nameController,
        _emailController,
        _passwordController,
        _confirmPasswordController,
      ]),
      builder: (context, form) => AuthScaffold(
        title: 'Create Account',
        subtitle: 'Join Turbo Template to get started',
        progress: _progress,
        isBusy: isLoading,
        showBack: true,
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
              controller: _nameController,
              textInputAction: TextInputAction.next,
              textCapitalization: TextCapitalization.words,
              autofillHints: const [AutofillHints.name],
              labelText: 'Name',
              prefixIcon: const Icon(Icons.person_outlined),
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'Name is required';
                }
                return null;
              },
            ),
            const SizedBox(height: AppSpacing.s12),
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
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.newPassword],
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
            ),
            const SizedBox(height: AppSpacing.s12),
            AppTextField(
              controller: _confirmPasswordController,
              obscureText: _obscureConfirmPassword,
              textInputAction: TextInputAction.done,
              labelText: 'Confirm Password',
              prefixIcon: const Icon(Icons.lock_outlined),
              suffixIcon: IconButton(
                // Icon-only, so the tooltip is also its spoken label.
                tooltip: _obscureConfirmPassword
                    ? 'Show confirm password'
                    : 'Hide confirm password',
                icon: Icon(
                  _obscureConfirmPassword
                      ? Icons.visibility_off
                      : Icons.visibility,
                ),
                onPressed: () {
                  setState(() {
                    _obscureConfirmPassword = !_obscureConfirmPassword;
                  });
                },
              ),
              validator: (value) {
                if (value == null || value.isEmpty) {
                  return 'Please confirm your password';
                }
                if (value != _passwordController.text) {
                  return 'Passwords do not match';
                }
                return null;
              },
              onFieldSubmitted: (_) => _handleSignUp(),
            ),
            AuthError(title: 'Sign Up Failed', message: _failure),
            const SizedBox(height: AppSpacing.s24),
            AppButton(
              onPressed: isLoading ? null : _handleSignUp,
              isLoading: isLoading,
              child: const Text('Sign Up'),
            ),
            const SizedBox(height: AppSpacing.s16),
            // Wraps instead of overflowing at large system font sizes.
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  'Already have an account?',
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                AppTextButton(
                  onPressed: () => context.pop(),
                  child: const Text('Sign In'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Takes the place of the form once the account waits for its email link.
class _VerifyEmail extends StatelessWidget {
  const _VerifyEmail({required this.email});

  final String email;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          liveRegion: true,
          child: Text.rich(
            TextSpan(
              children: [
                const TextSpan(text: 'We sent a link to '),
                TextSpan(
                  text: email,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                const TextSpan(
                  text:
                      '. Open it to verify your account, then come back and '
                      'sign in.',
                ),
              ],
            ),
            style: text.bodyLarge,
          ),
        ),
        const SizedBox(height: AppSpacing.s24),
        AppButton(
          onPressed: () => context.pop(),
          child: const Text('Go to Sign In'),
        ),
      ],
    );
  }
}
