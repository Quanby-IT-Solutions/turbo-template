import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/widgets/tour_item.dart';
import 'package:mobile/features/auth/data/models/user_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/home/presentation/widgets/lap_track.dart';
import 'package:mobile/features/home/presentation/widgets/up_next.dart';
import 'package:mobile/features/todos/presentation/providers/todos_provider.dart';
import 'package:mobile/shared/utils/format_date.dart';
import 'package:mobile/shared/widgets/section_header.dart';
import 'package:mobile/shared/widgets/track_header.dart';

class DashboardTab extends ConsumerWidget {
  const DashboardTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    final todos = ref.watch(todosListProvider.select((todos) => todos.value));
    final done = todos?.where((todo) => todo.completed).length;
    final name = user?.name.trim() ?? '';

    return Scaffold(
      body: LayoutBuilder(
        builder: (context, constraints) {
          final columns = constraints.maxWidth >= AppLayout.wide;
          final gutter = AppLayout.gutter(constraints.maxWidth);
          final body = columns
              ? AppLayout.gutter(
                  constraints.maxWidth,
                  maxWidth: AppLayout.columnsMaxWidth,
                )
              : gutter;
          final content = columns ? 440.0 : constraints.maxWidth - gutter * 2;
          final account = _Account(user: user, isBeside: columns);

          return CustomScrollView(
            key: const PageStorageKey('home'),
            slivers: [
              TrackHeader(
                title: 'Hello,\n${name.isEmpty ? 'there' : name}',
                collapsedTitle: 'Home',
                gutter: body,
                progress: todos == null || todos.isEmpty
                    ? null
                    : done! / todos.length,
                showLanes: false,
                childWidth: columns ? content : null,
                childHeight: LapTrack.heightFor(context, content),
                wrapTitle: (title) => TourItem(
                  tabIndex: 0,
                  order: 0,
                  title: 'Welcome!',
                  description:
                      'This is your personalized dashboard with a greeting '
                      'and account overview.',
                  child: title,
                ),
                child: LapTrack(done: done, total: todos?.length),
              ),
              SliverPadding(
                padding: EdgeInsets.fromLTRB(body, 0, body, 48),
                sliver: SliverToBoxAdapter(
                  child: columns
                      ? Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Expanded(flex: 3, child: UpNext()),
                            const SizedBox(width: AppSpacing.s48),
                            Expanded(flex: 2, child: account),
                          ],
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [const UpNext(), account],
                        ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Account extends StatelessWidget {
  const _Account({required this.user, required this.isBeside});

  final UserModel? user;

  /// Next to "Up next" instead of below it.
  final bool isBeside;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionHeader(
          title: 'Your Account',
          isFirst: isBeside,
          // As tall as the button in the heading it lines up with.
          trailing: isBeside ? const SizedBox(height: 48) : null,
        ),
        TourItem(
          tabIndex: 0,
          order: 1,
          title: 'Your Email',
          description: 'View your registered email address here.',
          child: _Fact(label: 'Email', value: user?.email ?? '—'),
        ),
        const Divider(),
        TourItem(
          tabIndex: 0,
          order: 2,
          title: 'Member Since',
          description: 'See when you joined the platform.',
          child: _Fact(
            label: 'Member Since',
            value: formatDate(context, user?.createdAt),
          ),
        ),
      ],
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.s16),
        child: Wrap(
          alignment: WrapAlignment.spaceBetween,
          spacing: AppSpacing.s16,
          runSpacing: AppSpacing.s4,
          children: [
            Text(
              label,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            Text(value, style: theme.textTheme.titleMedium),
          ],
        ),
      ),
    );
  }
}
