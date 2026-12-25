import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/widgets/tour_item.dart';
import 'package:mobile/features/auth/data/models/user_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/profile/presentation/widgets/delete_account_tile.dart';
import 'package:mobile/shared/utils/format_date.dart';
import 'package:mobile/shared/widgets/section_header.dart';
import 'package:mobile/shared/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/track_header.dart';
import 'package:mobile/shared/widgets/user_avatar.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  static const double _avatarSize = 60;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);

    return Scaffold(
      body: CustomScrollView(
        slivers: [
          TrackHeader(
            title: user?.name ?? 'Unknown',
            // A name can be too long for the bar, and scrolled down the bar
            // should say which screen this is.
            collapsedTitle: 'Profile',
            subtitle: user?.email,
            wrapTitle: (title) => TourItem(
              tabIndex: 2,
              order: 0,
              title: 'Your Profile',
              description: 'View and manage your account details here.',
              child: title,
            ),
            laneBadge: TourItem(
              tabIndex: 2,
              order: 1,
              title: 'Profile Picture',
              description:
                  'Your avatar is generated from your name initial. '
                  'Tap to customize in a future update.',
              targetShapeBorder: const StadiumBorder(),
              child: UserAvatar(
                name: user?.name,
                imageUrl: user?.image,
                size: _avatarSize,
              ),
            ),
          ),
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
                      tabIndex: 2,
                      order: 2,
                      title: 'Account Details',
                      description: 'View your account information at a glance.',
                      child: _AccountDetails(user: user),
                    ),

                    // Account deletion. Deliberately not wrapped in a
                    // TourItem: the feature tour walks a new user through the
                    // screen, and the one irreversible action on it is not
                    // something to highlight.
                    const SectionHeader(title: 'Danger Zone'),
                    const SettingsGroup(children: [DeleteAccountTile()]),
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

class _AccountDetails extends StatelessWidget {
  const _AccountDetails({required this.user});

  final UserModel? user;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader(title: 'Account Information', isFirst: true),
        SettingsGroup(
          children: [
            _DetailRow(
              label: 'Email',
              value: user?.email ?? '—',
              footer: user == null
                  ? null
                  : _EmailStatus(verified: user!.emailVerified),
            ),
            _DetailRow(
              label: 'Member Since',
              value: formatDate(context, user?.createdAt),
            ),
            if (user?.updatedAt case final updatedAt?)
              _DetailRow(
                label: 'Last Updated',
                value: formatDate(context, updatedAt),
              ),
            _DetailRow(label: 'User ID', value: user?.id ?? '—'),
          ],
        ),
      ],
    );
  }
}

/// A fact and its name, read out as one item. The value wraps, never cuts.
class _DetailRow extends StatelessWidget {
  const _DetailRow({required this.label, required this.value, this.footer});

  final String label;
  final String value;
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.s20,
          vertical: AppSpacing.s12,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: theme.textTheme.labelMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.s4),
            Text(value, style: theme.textTheme.bodyLarge),
            ?footer,
          ],
        ),
      ),
    );
  }
}

/// Unverified is something to know, not something that went wrong, so it does
/// not use the error color.
class _EmailStatus extends StatelessWidget {
  const _EmailStatus({required this.verified});

  final bool verified;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = verified
        ? theme.colorScheme.secondary
        : theme.colorScheme.onSurfaceVariant;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.s8),
      child: Row(
        children: [
          Icon(
            verified ? Icons.check_circle_rounded : Icons.info_outline_rounded,
            size: 20,
            color: color,
          ),
          const SizedBox(width: AppSpacing.s8),
          Flexible(
            child: Text(
              verified ? 'Verified' : 'Unverified',
              style: theme.textTheme.labelMedium?.copyWith(color: color),
            ),
          ),
        ],
      ),
    );
  }
}
