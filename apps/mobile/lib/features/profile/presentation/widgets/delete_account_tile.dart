import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/features/auth/data/auth_repository.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/shared/widgets/app_button.dart';
import 'package:mobile/shared/widgets/app_text_field.dart';

/// The in-app route to permanent account deletion.
///
/// App Store Review Guideline 5.1.1(v) requires an app that offers account
/// creation to offer deletion from inside the app. A link out to a web form
/// does not satisfy it, which is why this flow begins and ends here.
///
/// Styled destructively and placed last on the profile screen on purpose: it
/// is the one action on that screen that cannot be undone.
class DeleteAccountTile extends StatelessWidget {
  const DeleteAccountTile({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return ListTile(
      leading: Icon(
        Icons.delete_forever_outlined,
        color: theme.colorScheme.error,
      ),
      title: Text(
        'Delete Account',
        style: TextStyle(color: theme.colorScheme.error),
      ),
      subtitle: const Text('Permanently removes your account and its data'),
      onTap: () => showDialog<void>(
        context: context,
        // Closing mid-request would hide the outcome of a destructive call.
        barrierDismissible: false,
        builder: (_) => const _DeleteAccountDialog(),
      ),
    );
  }
}

class _DeleteAccountDialog extends ConsumerStatefulWidget {
  const _DeleteAccountDialog();

  @override
  ConsumerState<_DeleteAccountDialog> createState() =>
      _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends ConsumerState<_DeleteAccountDialog> {
  final _password = TextEditingController();
  final _errorKey = GlobalKey();
  bool _deleting = false;

  /// The server said there is no password to check. Only then may the dialog
  /// delete without one, and only through a button that says so.
  bool _hasNoPassword = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    // The confirm button is disabled while the field is empty, so the dialog
    // has to rebuild as it is typed into. Without this the button stays
    // disabled no matter what is entered.
    _password.addListener(_onPasswordChanged);
  }

  void _onPasswordChanged() => setState(() {});

  @override
  void dispose() {
    _password.removeListener(_onPasswordChanged);
    _password.dispose();
    super.dispose();
  }

  /// Maps a refusal to something a user can act on.
  ///
  /// The reason matters more than the wording: "wrong password" is retryable
  /// without leaving the dialog, "sign in again" is not, and "not enabled" is
  /// an operator's problem that the user can do nothing about. A single
  /// generic failure message would make all three look like the first.
  static String _messageFor(DeleteAccountFailure failure) {
    switch (failure) {
      case DeleteAccountFailure.invalidPassword:
        return 'That password is incorrect.';
      case DeleteAccountFailure.noPasswordSet:
        return 'This account signs in with Google and has no password. '
            'You can delete it without one.';
      case DeleteAccountFailure.reauthenticationRequired:
        return 'For your security, sign in again before deleting your account.';
      case DeleteAccountFailure.notEnabled:
        return 'Account deletion is unavailable right now. Please contact support.';
      case DeleteAccountFailure.unknown:
        return 'Something went wrong. Please try again.';
    }
  }

  void _showError(DeleteAccountFailure failure) {
    setState(() {
      _deleting = false;
      _hasNoPassword =
          _hasNoPassword || failure == DeleteAccountFailure.noPasswordSet;
      _error = _messageFor(failure);
    });
    // With the keyboard open or large text, the message can start below the
    // part of the dialog that is in view.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final target = _errorKey.currentContext;
      if (target != null) Scrollable.ensureVisible(target, alignment: 1);
    });
  }

  Future<void> _submit() async {
    if (_deleting) return;
    // Also reached from the keyboard's Done key, which nothing disables. A
    // blank password is sent as a passwordless delete, and that succeeds on a
    // fresh session.
    if (_password.text.isEmpty && !_hasNoPassword) return;
    setState(() {
      _deleting = true;
      _error = null;
    });

    try {
      await ref
          .read(authStateProvider.notifier)
          .deleteAccount(password: _hasNoPassword ? '' : _password.text);

      // Close before the router reacts to the now-signed-out state, so the
      // dialog is not left mounted over the login screen.
      if (mounted) Navigator.of(context).pop();
    } on DeleteAccountException catch (error) {
      if (!mounted) return;
      _showError(error.failure);
    } catch (_) {
      if (!mounted) return;
      _showError(DeleteAccountFailure.unknown);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return PopScope(
      // Leaving mid-request would hide the outcome of a destructive call.
      canPop: !_deleting,
      child: AlertDialog(
        // The text and the field scroll; the two buttons stay in reach above the
        // keyboard.
        scrollable: true,
        insetPadding: const EdgeInsets.all(AppSpacing.s24),
        actionsPadding: const EdgeInsets.fromLTRB(
          AppSpacing.s16,
          0,
          AppSpacing.s16,
          AppSpacing.s16,
        ),
        title: const Text('Delete Account'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Says what goes and that it is immediate. Both stores expect the
            // consequence to be stated before the confirming tap, not after.
            const Text(
              'This permanently deletes your account, your todos, and your '
              'sessions on every device. It happens immediately and cannot be '
              'undone.',
            ),
            const SizedBox(height: AppSpacing.s16),
            if (!_hasNoPassword)
              AppTextField(
                controller: _password,
                labelText: 'Password',
                obscureText: true,
                autofocus: true,
                autofillHints: const [AutofillHints.password],
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => _submit(),
              ),
            if (_error != null) ...[
              const SizedBox(height: AppSpacing.s12),
              Semantics(
                key: _errorKey,
                liveRegion: true,
                child: Text(
                  _error!,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.error,
                  ),
                ),
              ),
            ],
          ],
        ),
        actions: [
          TextButton(
            onPressed: _deleting ? null : () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          AppButton(
            // Disabled on an empty field rather than submitting and letting the
            // server answer, for the reason in [_submit].
            onPressed: _password.text.isEmpty && !_hasNoPassword
                ? null
                : _submit,
            isDestructive: true,
            isLoading: _deleting,
            child: Text(
              _hasNoPassword ? 'Delete Without Password' : 'Delete Account',
              textAlign: TextAlign.center,
            ),
          ),
        ],
      ),
    );
  }
}
