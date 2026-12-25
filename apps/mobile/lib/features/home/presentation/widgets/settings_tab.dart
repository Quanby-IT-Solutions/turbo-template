import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/widgets/tour_item.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/home/presentation/providers/tour_provider.dart';
import 'package:mobile/features/home/presentation/utils/open_tab.dart';
import 'package:mobile/features/home/presentation/widgets/notification_settings_tile.dart';
import 'package:mobile/features/home/presentation/widgets/preview_features_tile.dart';
import 'package:mobile/features/home/presentation/widgets/theme_mode_picker.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/services/storage/tour_storage_service.dart';
import 'package:mobile/shared/widgets/app_card.dart';
import 'package:mobile/shared/widgets/app_toast.dart';
import 'package:mobile/shared/widgets/confirm_dialog.dart';
import 'package:mobile/shared/widgets/section_header.dart';
import 'package:mobile/shared/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/track_header.dart';
import 'package:mobile/shared/widgets/user_avatar.dart';

class SettingsTab extends ConsumerWidget {
  const SettingsTab({super.key});

  /// Where Profile sits in the tab bar.
  static const _profileTab = 2;

  Future<void> _signOut(BuildContext context, WidgetRef ref) async {
    final confirmed = await showConfirmDialog(
      context,
      title: 'Sign Out?',
      message: 'You will need to sign in again to use the app.',
      confirmLabel: 'Sign Out',
    );
    if (!confirmed || !context.mounted) return;

    try {
      await ref.read(authStateProvider.notifier).signOut();
    } on DioException {
      // The server could not be told, but signOut() has already cleared the
      // session here, so the message below is true. Any other failure may
      // mean the session was not cleared, and is not caught.
    }
    AppToast.success('Signed out');
  }

  void _replayTour(WidgetRef ref) {
    final userId = ref.read(currentUserProvider)?.id;
    if (userId != null) {
      ref.read(tourStorageServiceProvider).resetTour(userId);
    }
    ref.read(tourTriggerProvider.notifier).trigger();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      body: CustomScrollView(
        slivers: [
          const TrackHeader(title: 'Settings'),
          SliverLayoutBuilder(
            builder: (context, constraints) => SliverPadding(
              padding: EdgeInsets.symmetric(
                horizontal: AppLayout.gutter(constraints.crossAxisExtent),
              ),
              sliver: SliverToBoxAdapter(
                // One box, not a lazy list: every TourItem has to be mounted
                // for the tour to find it.
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    TourItem(
                      tabIndex: 3,
                      order: 0,
                      title: 'Your Profile',
                      description: 'View your account details at a glance.',
                      child: _IdentityRow(
                        onTap: () => openTab(ref, _profileTab),
                      ),
                    ),

                    const TourItem(
                      tabIndex: 3,
                      order: 1,
                      title: 'Theme Settings',
                      description:
                          'Choose between System, Light, or Dark theme to '
                          'customize your experience.',
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          SectionHeader(title: 'Appearance'),
                          ThemeModePicker(),
                        ],
                      ),
                    ),

                    // Shown only while notifications are off.
                    const NotificationSettingsTile(),

                    // Shown only while the `mobile-preview` PostHog flag is on.
                    const PreviewFeaturesTile(),

                    const SectionHeader(title: 'Account'),
                    SettingsGroup(
                      children: [
                        TourItem(
                          tabIndex: 3,
                          order: 2,
                          title: 'Replay Tour',
                          description:
                              'Tap here anytime to replay this feature tour.',
                          child: ListTile(
                            leading: const Icon(Icons.tour_outlined),
                            title: const Text('Take a Tour'),
                            subtitle: const Text('Replay the feature tour'),
                            onTap: () => _replayTour(ref),
                          ),
                        ),
                        ListTile(
                          leading: const Icon(Icons.replay_outlined),
                          title: const Text('Reset Onboarding'),
                          subtitle: const Text('Show onboarding screens again'),
                          // No message: the router opens onboarding at once,
                          // which is the result itself.
                          onTap: () => ref
                              .read(onboardingStateProvider.notifier)
                              .resetOnboarding(),
                        ),
                        ListTile(
                          leading: const Icon(Icons.logout),
                          title: const Text('Sign Out'),
                          onTap: () => _signOut(context, ref),
                        ),
                      ],
                    ),
                    SizedBox(
                      height:
                          AppSpacing.s32 + MediaQuery.paddingOf(context).bottom,
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Who is signed in, and the way to their profile.
class _IdentityRow extends ConsumerWidget {
  const _IdentityRow({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    final theme = Theme.of(context);
    final avatar = UserAvatar(
      name: user?.name,
      imageUrl: user?.image,
      size: 44,
    );
    // Beside the picture, large text would get only a few letters per line.
    final large = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    return MergeSemantics(
      child: Semantics(
        button: true,
        hint: 'Opens your profile',
        child: AppCard(
          onTap: onTap,
          padding: const EdgeInsets.all(AppSpacing.s16),
          child: Row(
            children: [
              if (!large) ...[avatar, const SizedBox(width: AppSpacing.s16)],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (large) ...[
                      avatar,
                      const SizedBox(height: AppSpacing.s12),
                    ],
                    Text(
                      user?.name ?? 'Unknown',
                      style: theme.textTheme.titleMedium,
                    ),
                    if (user != null)
                      Text(
                        user.email,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.s8),
              Icon(
                Icons.chevron_right_rounded,
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
