import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_styles.dart';

class SectionHeader extends StatelessWidget {
  final String title;

  /// Sits at the end of the line, such as a count.
  final Widget? trailing;

  /// Less room above, for the first section under a header.
  final bool isFirst;

  const SectionHeader({
    super.key,
    required this.title,
    this.trailing,
    this.isFirst = false,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        top: isFirst ? 0 : AppSpacing.s32,
        // A button brings its own room.
        bottom: trailing is ButtonStyleButton ? 0 : AppSpacing.s12,
      ),
      child: SizedBox(
        width: double.infinity,
        // Large text moves the trailing part to its own line.
        child: Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Semantics(
              header: true,
              child: LayoutBuilder(
                builder: (context, constraints) => Text(
                  title,
                  style: AppType.fit(
                    Theme.of(context).textTheme.titleLarge!,
                    title,
                    maxWidth: constraints.maxWidth,
                    scaler: MediaQuery.textScalerOf(context),
                    weight: 750,
                  ),
                ),
              ),
            ),
            ?trailing,
          ],
        ),
      ),
    );
  }
}
